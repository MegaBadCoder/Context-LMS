-- Миграция 0004: схема модуля курсов для LMS-платформы «Контекст».
-- Добавляет таблицы courses, course_sections, lessons, test_assignments,
-- course_enrollments, lesson_progress, три enum-типа, RLS-политики, триггеры,
-- расширяет RLS на test_attempts (preview + real режимы), storage-бакеты.
-- Применяется вручную в Supabase Dashboard → SQL Editor.

-- ============================================================
-- 0. Дроп объектов этой миграции (идемпотентный повторный запуск)
-- ============================================================

-- Триггеры на новых таблицах (courses, test_assignments) удаляются автоматически
-- при drop table ... cascade ниже. Здесь дропаем только триггер на существующей
-- test_attempts (которая в эту миграцию не дропается).
drop trigger if exists test_attempts_link_immutable on public.test_attempts;

-- функции (CASCADE — каскадно дропает зависимые триггеры на повторных запусках,
-- когда таблицы test_assignments / course_enrollments уже существуют)
drop function if exists public.test_assignments_owner_check() cascade;
drop function if exists public.test_attempts_link_immutable() cascade;
drop function if exists public.course_enrollments_link_immutable() cascade;

-- RLS-политики на test_attempts (будут воссозданы в §6)
drop policy if exists "test_attempts insert preview" on public.test_attempts;
drop policy if exists "test_attempts owner update" on public.test_attempts;
drop policy if exists "test_attempts insert real" on public.test_attempts;
drop policy if exists "test_attempts owner update preview" on public.test_attempts;
drop policy if exists "test_attempts owner update real" on public.test_attempts;

-- storage-политики для наших новых бакетов
-- (public-select политики не создаём — публичные бакеты раздают по URL
--  /storage/v1/object/public/... без обращения к storage.objects;
--  паттерн закреплён в 0003_security_hardening для avatars/covers)
drop policy if exists "authors upload own course-cover" on storage.objects;
drop policy if exists "authors update own course-cover" on storage.objects;
drop policy if exists "authors delete own course-cover" on storage.objects;
drop policy if exists "authors upload own lesson-image" on storage.objects;
drop policy if exists "authors update own lesson-image" on storage.objects;
drop policy if exists "authors delete own lesson-image" on storage.objects;

-- таблицы в обратном порядке FK-зависимостей
drop table if exists public.lesson_progress cascade;
drop table if exists public.course_enrollments cascade;
drop table if exists public.test_assignments cascade;
drop table if exists public.lessons cascade;
drop table if exists public.course_sections cascade;
drop table if exists public.courses cascade;

-- enum-типы
drop type if exists public.lesson_progress_status;
drop type if exists public.enrollment_status;
drop type if exists public.course_status;

-- ============================================================
-- 1. Enum-типы
-- ============================================================

do $$ begin
  create type public.course_status as enum ('draft', 'published', 'archived');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.enrollment_status as enum ('active', 'completed', 'abandoned');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.lesson_progress_status as enum ('not_started', 'in_progress', 'completed');
exception when duplicate_object then null; end $$;

-- ============================================================
-- 2. Таблицы (в порядке FK-зависимостей)
-- ============================================================

-- 2.1 Курсы
create table public.courses (
  id uuid primary key default gen_random_uuid(),
  author_user_id uuid not null references public.users (id) on delete cascade,
  title text not null,
  slug text not null,
  description text,
  cover_image text,
  status public.course_status not null default 'draft',
  category text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (author_user_id, slug)
);

create index if not exists courses_status_created_at_idx
  on public.courses (status, created_at);

-- 2.2 Разделы курса
create table public.course_sections (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses (id) on delete cascade,
  title text not null,
  description text,
  order_index int not null default 0
);

create index if not exists course_sections_course_order_idx
  on public.course_sections (course_id, order_index);

-- 2.3 Уроки
create table public.lessons (
  id uuid primary key default gen_random_uuid(),
  section_id uuid not null references public.course_sections (id) on delete cascade,
  title text not null,
  slug text not null,
  content_json jsonb,
  order_index int not null default 0,
  is_published boolean not null default false,
  unique (section_id, slug)
);

create index if not exists lessons_section_order_idx
  on public.lessons (section_id, order_index);

-- 2.4 Назначения тестов (тест привязан к курсу, разделу или уроку — ровно к одному)
create table public.test_assignments (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references public.tests (id) on delete cascade,
  -- ровно одно из трёх NOT NULL — CHECK ниже
  course_id uuid references public.courses (id) on delete cascade,
  section_id uuid references public.course_sections (id) on delete cascade,
  lesson_id uuid references public.lessons (id) on delete cascade,
  order_index int not null default 0,
  title_override text,
  passing_score int not null default 70,
  is_required boolean not null default true,
  blocks_progress boolean not null default false,
  max_attempts int,
  time_limit_min int,
  show_correct_answers public.test_show_answers_mode not null default 'after_pass',
  created_at timestamptz not null default now(),
  constraint test_assignments_exactly_one_parent check (
    ((course_id is not null)::int + (section_id is not null)::int + (lesson_id is not null)::int) = 1
  )
);

create index if not exists test_assignments_test_id_idx
  on public.test_assignments (test_id);

create index if not exists test_assignments_course_id_idx
  on public.test_assignments (course_id);

create index if not exists test_assignments_section_id_idx
  on public.test_assignments (section_id);

create index if not exists test_assignments_lesson_id_idx
  on public.test_assignments (lesson_id);

-- 2.5 Записи студентов на курсы
create table public.course_enrollments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  status public.enrollment_status not null default 'active',
  enrolled_at timestamptz not null default now(),
  started_at timestamptz,
  last_activity_at timestamptz,
  completed_at timestamptz,
  -- при удалении урока — обнуляем указатель, запись остаётся
  last_lesson_id uuid references public.lessons (id) on delete set null,
  completion_percent int not null default 0,
  unique (user_id, course_id)
);

create index if not exists course_enrollments_course_status_idx
  on public.course_enrollments (course_id, status);

-- 2.6 Прогресс по урокам
create table public.lesson_progress (
  id uuid primary key default gen_random_uuid(),
  enrollment_id uuid not null references public.course_enrollments (id) on delete cascade,
  lesson_id uuid not null references public.lessons (id) on delete cascade,
  status public.lesson_progress_status not null default 'not_started',
  completed_at timestamptz,
  last_activity_at timestamptz,
  unique (enrollment_id, lesson_id)
);

-- ============================================================
-- 3. Триггеры
-- ============================================================

-- 3.1 updated_at для courses (переиспользуем public.set_updated_at() из 0001)
create trigger courses_set_updated_at
  before update on public.courses
  for each row execute function public.set_updated_at();

-- 3.2 Проверка: тест в test_assignments должен принадлежать тому же автору,
--     что и курс/раздел/урок, к которому он привязан.
--     По образцу tests_folder_owner_check из 0002 (обновлён в 0003).
create or replace function public.test_assignments_owner_check()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_test_author uuid;
  v_context_author uuid;
begin
  -- получаем автора теста
  select author_user_id into v_test_author
  from public.tests
  where id = new.test_id;

  -- определяем, к чему привязано назначение, и тянем автора через цепочку
  if new.course_id is not null then
    select author_user_id into v_context_author
    from public.courses
    where id = new.course_id;

  elsif new.section_id is not null then
    select c.author_user_id into v_context_author
    from public.course_sections s
    join public.courses c on c.id = s.course_id
    where s.id = new.section_id;

  elsif new.lesson_id is not null then
    select c.author_user_id into v_context_author
    from public.lessons l
    join public.course_sections s on s.id = l.section_id
    join public.courses c on c.id = s.course_id
    where l.id = new.lesson_id;
  end if;

  if v_test_author is distinct from v_context_author then
    raise exception
      'test_assignments: test author (%) does not match course/section/lesson author (%)',
      v_test_author, v_context_author;
  end if;

  return new;
end;
$$;

create trigger test_assignments_owner_check
  before insert or update on public.test_assignments
  for each row execute function public.test_assignments_owner_check();

-- 3.3 Запрет изменения assignment_id / enrollment_id в test_attempts после INSERT.
--     WITH CHECK в RLS не видит OLD, поэтому иммутабельность закрывается триггером.
create or replace function public.test_attempts_link_immutable()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if old.assignment_id is distinct from new.assignment_id
     or old.enrollment_id is distinct from new.enrollment_id
  then
    raise exception
      'test_attempts: assignment_id and enrollment_id are immutable after insert';
  end if;
  return new;
end;
$$;

create trigger test_attempts_link_immutable
  before update on public.test_attempts
  for each row execute function public.test_attempts_link_immutable();

-- 3.4 Запрет изменения user_id / course_id у course_enrollments после INSERT.
--     RLS WITH CHECK не видит OLD — иммутабельность FK закрывается триггером
--     (по образцу test_attempts_link_immutable из §3.3).
create or replace function public.course_enrollments_link_immutable()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if old.user_id is distinct from new.user_id
     or old.course_id is distinct from new.course_id
  then
    raise exception
      'course_enrollments: user_id and course_id are immutable after insert';
  end if;
  return new;
end;
$$;

create trigger course_enrollments_link_immutable
  before update on public.course_enrollments
  for each row execute function public.course_enrollments_link_immutable();

-- ============================================================
-- 4. RLS — courses, course_sections, lessons
-- ============================================================

-- 4.1 courses
alter table public.courses enable row level security;

-- анонимный и аутентифицированный select только опубликованных курсов
create policy "courses select published"
  on public.courses for select
  to anon, authenticated
  using (status = 'published');

-- автор видит свои курсы в любом статусе
create policy "courses author select own"
  on public.courses for select
  to authenticated
  using (author_user_id = auth.uid());

create policy "courses author insert"
  on public.courses for insert
  to authenticated
  with check (author_user_id = auth.uid());

create policy "courses author update"
  on public.courses for update
  to authenticated
  using (author_user_id = auth.uid())
  with check (author_user_id = auth.uid());

create policy "courses author delete"
  on public.courses for delete
  to authenticated
  using (author_user_id = auth.uid());

-- 4.2 course_sections: управление только автором курса
alter table public.course_sections enable row level security;

create policy "course_sections author all"
  on public.course_sections for all
  to authenticated
  using (
    course_id in (select id from public.courses where author_user_id = auth.uid())
  )
  with check (
    course_id in (select id from public.courses where author_user_id = auth.uid())
  );

-- 4.3 lessons: управление только автором через цепочку section → course
alter table public.lessons enable row level security;

create policy "lessons author all"
  on public.lessons for all
  to authenticated
  using (
    section_id in (
      select id from public.course_sections
      where course_id in (select id from public.courses where author_user_id = auth.uid())
    )
  )
  with check (
    section_id in (
      select id from public.course_sections
      where course_id in (select id from public.courses where author_user_id = auth.uid())
    )
  );

-- ============================================================
-- 5. RLS — test_assignments, course_enrollments, lesson_progress
-- ============================================================

-- 5.1 test_assignments: автор управляет своими назначениями.
--     Cross-ownership (тест ↔ курс) проверяется триггером (§3.2), не дублируется в RLS.
alter table public.test_assignments enable row level security;

create policy "test_assignments author all"
  on public.test_assignments for all
  to authenticated
  using (
    test_id in (select id from public.tests where author_user_id = auth.uid())
  )
  with check (
    test_id in (select id from public.tests where author_user_id = auth.uid())
  );

-- 5.2 course_enrollments
alter table public.course_enrollments enable row level security;

-- студент видит свои записи и может обновлять
create policy "course_enrollments owner select"
  on public.course_enrollments for select
  to authenticated
  using (user_id = auth.uid());

-- запись на курс: только на опубликованный курс
create policy "course_enrollments owner insert"
  on public.course_enrollments for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and course_id in (select id from public.courses where status = 'published')
  );

-- обновление статуса / прогресса — только своя запись
create policy "course_enrollments owner update"
  on public.course_enrollments for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- автор курса видит все записи для своих курсов (аналитика, Phase 6+)
create policy "course_enrollments course author select"
  on public.course_enrollments for select
  to authenticated
  using (
    course_id in (select id from public.courses where author_user_id = auth.uid())
  );

-- 5.3 lesson_progress: через enrollment текущего пользователя
alter table public.lesson_progress enable row level security;

create policy "lesson_progress owner all"
  on public.lesson_progress for all
  to authenticated
  using (
    enrollment_id in (select id from public.course_enrollments where user_id = auth.uid())
  )
  with check (
    enrollment_id in (select id from public.course_enrollments where user_id = auth.uid())
  );

-- ============================================================
-- 6. RLS rewrite для test_attempts (preview + real режимы)
-- ============================================================
-- Применять блок §6 единым SQL-вызовом, иначе появляется окно без RLS.
-- Старые политики "test_attempts insert preview" и "test_attempts owner update"
-- сброшены в §0. Здесь воссоздаём их и добавляем real-режим.

begin;

-- 6.1 Preview-режим INSERT: оба FK NULL, только автор тест может стартовать preview
create policy "test_attempts insert preview"
  on public.test_attempts for insert
  to authenticated
  with check (
    assignment_id is null
    and enrollment_id is null
    and user_id = auth.uid()
    and test_id in (select id from public.tests where author_user_id = auth.uid())
  );

-- 6.2 Real-режим INSERT: оба FK NOT NULL, студент записан на курс
create policy "test_attempts insert real"
  on public.test_attempts for insert
  to authenticated
  with check (
    assignment_id is not null
    and enrollment_id is not null
    and user_id = auth.uid()
    and enrollment_id in (
      select id from public.course_enrollments where user_id = auth.uid()
    )
    and assignment_id in (
      select id from public.test_assignments where test_id = test_attempts.test_id
    )
  );

-- 6.3 Preview-режим UPDATE: попытка без assignment_id (до привязки к курсу)
create policy "test_attempts owner update preview"
  on public.test_attempts for update
  to authenticated
  using (
    user_id = auth.uid()
    and assignment_id is null
    and enrollment_id is null
  )
  with check (
    user_id = auth.uid()
    and assignment_id is null
    and enrollment_id is null
  );

-- 6.4 Real-режим UPDATE: попытка с assignment_id (студент проходит тест в курсе).
--     Иммутабельность самих значений assignment_id/enrollment_id после INSERT
--     обеспечивается триггером test_attempts_link_immutable (§3.3).
create policy "test_attempts owner update real"
  on public.test_attempts for update
  to authenticated
  using (
    user_id = auth.uid()
    and assignment_id is not null
    and enrollment_id is not null
  )
  with check (
    user_id = auth.uid()
    and assignment_id is not null
    and enrollment_id is not null
  );

commit;

-- ============================================================
-- 7. Storage: бакеты course-covers и lesson-images
-- ============================================================

insert into storage.buckets (id, name, public)
values ('course-covers', 'course-covers', true)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('lesson-images', 'lesson-images', true)
on conflict (id) do nothing;

-- 7.1 course-covers: write-политики per-user folder.
-- Public read обеспечивается публичностью бакета (raздача через
-- /storage/v1/object/public/...), отдельная SELECT-политика не нужна
-- (паттерн из 0003_security_hardening — листинг с клиента не используется).
create policy "authors upload own course-cover"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'course-covers'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "authors update own course-cover"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'course-covers'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "authors delete own course-cover"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'course-covers'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- 7.2 lesson-images: write-политики per-user folder (без SELECT, см. 7.1)
create policy "authors upload own lesson-image"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'lesson-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "authors update own lesson-image"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'lesson-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "authors delete own lesson-image"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'lesson-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
