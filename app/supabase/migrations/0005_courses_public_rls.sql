-- Миграция 0005: публичный и enrolled-RLS для студенческого flow курсов.
-- Добавляет select-политики для anon/authenticated на course_sections и lessons
-- (только опубликованные курсы), enrolled-доступ к test_assignments и связанным
-- test_questions/test_answer_options/test_match_pairs через вспомогательную функцию.
-- Существующие author-политики из 0004 / 0002 НЕ затрагиваются (additive only).
-- Применяется вручную в Supabase Dashboard → SQL Editor.

-- ============================================================
-- 0. Дроп объектов этой миграции (идемпотентный повторный запуск)
-- ============================================================

-- Дроп функции CASCADE каскадно сносит все политики, ссылающиеся на неё.
-- Политики на таблицах, не зависящих от функции, дропаем явно.
drop function if exists public.enrolled_test_ids() cascade;

-- course_sections
drop policy if exists "course_sections public select published" on public.course_sections;

-- lessons
drop policy if exists "lessons public select published" on public.lessons;

-- test_assignments (enrolled — дропнется CASCADE от enrolled_test_ids, но на всякий случай)
drop policy if exists "test_assignments enrolled select" on public.test_assignments;

-- tests
drop policy if exists "tests enrolled select" on public.tests;

-- test_questions
drop policy if exists "test_questions enrolled select" on public.test_questions;

-- test_answer_options
drop policy if exists "test_answer_options enrolled select" on public.test_answer_options;

-- test_match_pairs
drop policy if exists "test_match_pairs enrolled select" on public.test_match_pairs;

-- ============================================================
-- 1. Вспомогательная функция: тесты, доступные enrolled-ученику
-- ============================================================
-- SECURITY DEFINER — обязательно. Без этого вызов изнутри политик `tests
-- enrolled select` запускает RLS на test_assignments, чья политика
-- `test_assignments author all` (0002) ссылается обратно на tests →
-- infinite recursion в политиках. DEFINER обходит RLS внутри функции тела,
-- но это безопасно: функция не принимает аргументов, фильтрует строго по
-- auth.uid() и возвращает только uuid'ы. search_path зафиксирован.

create or replace function public.enrolled_test_ids()
returns setof uuid
language sql security definer stable
set search_path = public
as $$
  select ta.test_id
  from public.test_assignments ta
  join public.course_enrollments e on e.user_id = auth.uid() and (
    e.course_id = ta.course_id
    or ta.section_id in (select id from public.course_sections where course_id = e.course_id)
    or ta.lesson_id in (
      select l.id from public.lessons l
      join public.course_sections cs on cs.id = l.section_id
      where cs.course_id = e.course_id
    )
  )
$$;

-- Доступ к функции — только для authenticated (anon не должен дёргать).
revoke all on function public.enrolled_test_ids() from public, anon;
grant execute on function public.enrolled_test_ids() to authenticated;

-- ============================================================
-- 2. course_sections — select для anon и authenticated
-- ============================================================
-- Раздел виден, если его курс опубликован.
-- Существующая политика "course_sections author all" остаётся.

create policy "course_sections public select published"
  on public.course_sections for select
  to anon, authenticated
  using (
    course_id in (select id from public.courses where status = 'published')
  );

-- ============================================================
-- 3. lessons — select для anon и authenticated
-- ============================================================
-- Урок виден, если он опубликован и принадлежит опубликованному курсу.
-- Существующая политика "lessons author all" остаётся.

create policy "lessons public select published"
  on public.lessons for select
  to anon, authenticated
  using (
    is_published = true
    and section_id in (
      select cs.id from public.course_sections cs
      join public.courses c on c.id = cs.course_id
      where c.status = 'published'
    )
  );

-- ============================================================
-- 4. test_assignments — select для enrolled-учеников
-- ============================================================
-- Ученик видит назначение, если он записан на курс, которому это назначение
-- принадлежит (прямо через course_id, или через section → course, или lesson → section → course).
-- Существующая политика "test_assignments author all" остаётся.

create policy "test_assignments enrolled select"
  on public.test_assignments for select
  to authenticated
  using (
    course_id in (
      select course_id from public.course_enrollments where user_id = auth.uid()
    )
    or section_id in (
      select cs.id from public.course_sections cs
      join public.course_enrollments e on e.course_id = cs.course_id
      where e.user_id = auth.uid()
    )
    or lesson_id in (
      select l.id from public.lessons l
      join public.course_sections cs on cs.id = l.section_id
      join public.course_enrollments e on e.course_id = cs.course_id
      where e.user_id = auth.uid()
    )
  );

-- ============================================================
-- 5. tests — select для enrolled-учеников
-- ============================================================
-- Существующая политика "tests author all" из 0002 остаётся.

create policy "tests enrolled select"
  on public.tests for select
  to authenticated
  using (
    id in (select * from public.enrolled_test_ids())
  );

-- ============================================================
-- 6. test_questions — select для enrolled-учеников
-- ============================================================
-- Ученики видят только активные (is_active = true) вопросы.
-- Существующая политика "test_questions author all" из 0002 остаётся.

create policy "test_questions enrolled select"
  on public.test_questions for select
  to authenticated
  using (
    is_active = true
    and test_id in (select * from public.enrolled_test_ids())
  );

-- ============================================================
-- 7. test_answer_options — select для enrolled-учеников
-- ============================================================
-- Доступ через вопрос: вопрос должен быть активным и из enrolled-теста.
-- Существующая политика "test_answer_options author all" из 0002 остаётся.

create policy "test_answer_options enrolled select"
  on public.test_answer_options for select
  to authenticated
  using (
    question_id in (
      select id from public.test_questions
      where test_id in (select * from public.enrolled_test_ids())
        and is_active = true
    )
  );

-- ============================================================
-- 8. test_match_pairs — select для enrolled-учеников
-- ============================================================
-- Аналогично test_answer_options.
-- Существующая политика "test_match_pairs author all" из 0002 остаётся.

create policy "test_match_pairs enrolled select"
  on public.test_match_pairs for select
  to authenticated
  using (
    question_id in (
      select id from public.test_questions
      where test_id in (select * from public.enrolled_test_ids())
        and is_active = true
    )
  );
