-- Миграция 0002: схема модуля тестов для LMS-платформы «Контекст».
-- Добавляет семейство таблиц test_*, два новых enum-типа, RLS-политики и триггеры.
-- Применяется вручную в Supabase Dashboard → SQL Editor.
-- Миграция независима от 0001: не модифицирует таблицы users, user_profiles, posts.

-- ============================================================
-- 0. Дроп объектов этой миграции (идемпотентный повторный запуск)
-- ============================================================

-- триггеры на test-таблицах
drop trigger if exists test_folders_set_updated_at on public.test_folders;
drop trigger if exists tests_set_updated_at on public.tests;
drop trigger if exists tests_folder_owner_check on public.tests;

-- функция проверки владельца папки
drop function if exists public.tests_folder_owner_check();

-- таблицы в обратном порядке FK-зависимостей
drop table if exists public.test_attempt_answers cascade;
drop table if exists public.test_attempts cascade;
drop table if exists public.test_match_pairs cascade;
drop table if exists public.test_answer_options cascade;
drop table if exists public.test_questions cascade;
drop table if exists public.tests cascade;
drop table if exists public.test_folders cascade;

-- enum-типы
drop type if exists public.test_show_answers_mode;
drop type if exists public.question_type;

-- ============================================================
-- 1. Enum-типы
-- ============================================================

do $$ begin
  create type public.question_type as enum ('single_choice', 'multiple_choice', 'matching');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.test_show_answers_mode as enum ('never', 'after_pass', 'after_each_attempt');
exception when duplicate_object then null; end $$;

-- ============================================================
-- 2. Таблицы (в порядке FK-зависимостей)
-- ============================================================

-- 2.1 Папки библиотеки тестов автора
create table public.test_folders (
  id uuid primary key default gen_random_uuid(),
  author_user_id uuid not null references public.users (id) on delete cascade,
  -- самоссылающаяся FK: NULL = папка в корне библиотеки
  parent_folder_id uuid references public.test_folders (id) on delete restrict,
  name text not null,
  order_index int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists test_folders_author_parent_order_idx
  on public.test_folders (author_user_id, parent_folder_id, order_index);

-- 2.2 Тесты в библиотеке автора
create table public.tests (
  id uuid primary key default gen_random_uuid(),
  author_user_id uuid not null references public.users (id) on delete cascade,
  -- on delete set null: при удалении папки тест остаётся в корне библиотеки
  folder_id uuid references public.test_folders (id) on delete set null,
  title text not null,
  description text,
  shuffle_questions boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists tests_author_folder_idx
  on public.tests (author_user_id, folder_id);

-- 2.3 Вопросы теста
create table public.test_questions (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references public.tests (id) on delete cascade,
  question_text text not null,
  type public.question_type not null,
  order_index int not null,
  -- Расхождение со схемой dbml: добавлено по требованию брифа разделов 4.4 и 8
  -- (скрытие вопроса автором; скрытые вопросы не попадают в попытки и max_score).
  is_active boolean not null default true
);

create index if not exists test_questions_test_order_idx
  on public.test_questions (test_id, order_index);

-- 2.4 Варианты ответа (single_choice / multiple_choice)
create table public.test_answer_options (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.test_questions (id) on delete cascade,
  option_text text not null,
  is_correct boolean not null default false,
  order_index int not null
);

create index if not exists test_answer_options_question_order_idx
  on public.test_answer_options (question_id, order_index);

-- 2.5 Пары сопоставления (matching)
create table public.test_match_pairs (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.test_questions (id) on delete cascade,
  prompt_text text not null,
  match_text text not null,
  order_index int not null
);

create index if not exists test_match_pairs_question_order_idx
  on public.test_match_pairs (question_id, order_index);

-- 2.6 Попытки прохождения теста
create table public.test_attempts (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references public.tests (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  attempt_number int not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  score numeric(7,2),
  max_score numeric(7,2),
  percentage numeric(5,2),
  is_passed boolean,
  -- FK на test_assignments будет добавлен миграцией 0003 (модуль курсов).
  assignment_id uuid,
  -- FK на course_enrollments будет добавлен миграцией 0003.
  enrollment_id uuid
);

create index if not exists test_attempts_enrollment_assignment_number_idx
  on public.test_attempts (enrollment_id, assignment_id, attempt_number);

create index if not exists test_attempts_user_assignment_idx
  on public.test_attempts (user_id, assignment_id);

-- 2.7 Ответы студента в рамках попытки
create table public.test_attempt_answers (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.test_attempts (id) on delete cascade,
  question_id uuid not null references public.test_questions (id) on delete cascade,
  response_data jsonb not null,
  points_earned numeric(5,2) not null default 0,
  is_fully_correct boolean,

  unique (attempt_id, question_id)
);

create index if not exists test_attempt_answers_attempt_question_idx
  on public.test_attempt_answers (attempt_id, question_id);

-- ============================================================
-- 3. Триггеры
-- ============================================================

-- 3.1 updated_at: переиспользуем функцию public.set_updated_at() из миграции 0001
create trigger tests_set_updated_at
  before update on public.tests
  for each row execute function public.set_updated_at();

create trigger test_folders_set_updated_at
  before update on public.test_folders
  for each row execute function public.set_updated_at();

-- 3.2 Проверка: тест должен лежать в папке того же автора
create or replace function public.tests_folder_owner_check()
returns trigger
language plpgsql
as $$
begin
  if new.folder_id is null then return new; end if;
  if not exists (
    select 1 from public.test_folders f
    where f.id = new.folder_id and f.author_user_id = new.author_user_id
  ) then
    raise exception 'tests.folder_id must reference a folder owned by tests.author_user_id';
  end if;
  return new;
end;
$$;

create trigger tests_folder_owner_check
  before insert or update on public.tests
  for each row execute function public.tests_folder_owner_check();

-- ============================================================
-- 4. RLS
-- ============================================================

-- Политика "tests select via assignment" (бриф §6) отложена до миграции 0003,
-- когда появятся course_enrollments и test_assignments.

-- 4.1 test_folders: только автор управляет своими папками
alter table public.test_folders enable row level security;

create policy "test_folders author all"
  on public.test_folders for all
  to authenticated
  using (author_user_id = auth.uid())
  with check (author_user_id = auth.uid());

-- 4.2 tests: только автор управляет своими тестами
alter table public.tests enable row level security;

create policy "tests author all"
  on public.tests for all
  to authenticated
  using (author_user_id = auth.uid())
  with check (author_user_id = auth.uid());

-- 4.3 test_questions: доступ через принадлежность к тесту автора
alter table public.test_questions enable row level security;

create policy "test_questions author all"
  on public.test_questions for all
  to authenticated
  using (
    test_id in (select id from public.tests where author_user_id = auth.uid())
  )
  with check (
    test_id in (select id from public.tests where author_user_id = auth.uid())
  );

-- 4.4 test_answer_options: доступ через цепочку question → test → автор
alter table public.test_answer_options enable row level security;

create policy "test_answer_options author all"
  on public.test_answer_options for all
  to authenticated
  using (
    question_id in (
      select id from public.test_questions
      where test_id in (select id from public.tests where author_user_id = auth.uid())
    )
  )
  with check (
    question_id in (
      select id from public.test_questions
      where test_id in (select id from public.tests where author_user_id = auth.uid())
    )
  );

-- 4.5 test_match_pairs: то же, что test_answer_options
alter table public.test_match_pairs enable row level security;

create policy "test_match_pairs author all"
  on public.test_match_pairs for all
  to authenticated
  using (
    question_id in (
      select id from public.test_questions
      where test_id in (select id from public.tests where author_user_id = auth.uid())
    )
  )
  with check (
    question_id in (
      select id from public.test_questions
      where test_id in (select id from public.tests where author_user_id = auth.uid())
    )
  );

-- 4.6 test_attempts: три политики (select для владельца, select для автора, insert для preview)
alter table public.test_attempts enable row level security;

-- владелец попытки видит свои попытки
create policy "test_attempts owner select"
  on public.test_attempts for select
  to authenticated
  using (user_id = auth.uid());

-- автор теста видит все попытки по своим тестам (для аналитики)
create policy "test_attempts author select"
  on public.test_attempts for select
  to authenticated
  using (
    test_id in (select id from public.tests where author_user_id = auth.uid())
  );

-- INSERT только для preview: assignment_id и enrollment_id должны быть NULL,
-- и только автор тест может создать такую попытку (инвариант 5)
create policy "test_attempts insert preview"
  on public.test_attempts for insert
  to authenticated
  with check (
    assignment_id is null
    and enrollment_id is null
    and user_id = auth.uid()
    and test_id in (select id from public.tests where author_user_id = auth.uid())
  );

-- владелец попытки может обновить её (записать finished_at, score и т.п.).
-- WITH CHECK дублирует preview-инвариант: нельзя через UPDATE прикрепить
-- попытку к assignment_id/enrollment_id (инвариант 5).
create policy "test_attempts owner update"
  on public.test_attempts for update
  to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and assignment_id is null
    and enrollment_id is null
  );

-- 4.7 test_attempt_answers: select + insert/update только пока попытка не завершена
alter table public.test_attempt_answers enable row level security;

-- владелец попытки видит свои ответы
create policy "test_attempt_answers owner select"
  on public.test_attempt_answers for select
  to authenticated
  using (
    attempt_id in (
      select id from public.test_attempts where user_id = auth.uid()
    )
  );

-- автор теста видит ответы в попытках своих тестов (для аналитики)
create policy "test_attempt_answers author select"
  on public.test_attempt_answers for select
  to authenticated
  using (
    attempt_id in (
      select id from public.test_attempts
      where test_id in (select id from public.tests where author_user_id = auth.uid())
    )
  );

-- владелец может добавлять ответы только в незавершённую попытку
create policy "test_attempt_answers owner insert"
  on public.test_attempt_answers for insert
  to authenticated
  with check (
    attempt_id in (
      select id from public.test_attempts
      where user_id = auth.uid() and finished_at is null
    )
  );

-- владелец может редактировать ответы только в незавершённую попытку
create policy "test_attempt_answers owner update"
  on public.test_attempt_answers for update
  to authenticated
  using (
    attempt_id in (
      select id from public.test_attempts
      where user_id = auth.uid() and finished_at is null
    )
  );
