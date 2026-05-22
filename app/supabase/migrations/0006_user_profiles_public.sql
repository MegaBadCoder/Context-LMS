-- Миграция 0006: публичный select для user_profiles + SECURITY DEFINER функция
-- для лендинга курсов.
--
-- Вариант A: broadens RLS to allow anon SELECT on user_profiles (рекомендуется).
-- Вариант B: SECURITY DEFINER функция get_course_landing() — обходит RLS для
--   публичных данных, вызывается из /courses/[authorSlug]/[slug].vue через RPC.
--
-- Инвариант I5: anon access to published landing works.
-- Существующие политики из 0001 не затрагиваются (additive only).

-- ============================================================
-- 0. Дроп объектов этой миграции (идемпотентный повторный запуск)
-- ============================================================

drop policy if exists "user_profiles public select" on public.user_profiles;
drop function if exists public.get_course_landing(text, text) cascade;

-- ============================================================
-- 1. Публичный select для user_profiles (slug-lookup + author info)
-- ============================================================
-- Позволяет анонимным пользователям находить профиль автора по slug
-- при отображении лендинга курса (например /courses/<authorSlug>/<courseSlug>).
-- Только публично-полезные поля видны через представление — этот подход
-- делает ALL поля user_profiles доступными. Если нужны ограничения,
-- используйте Вариант B (RPC функцию) вместо этой политики.

create policy "user_profiles public select"
  on public.user_profiles for select
  to anon, authenticated
  using (true);

-- ============================================================
-- 2. (Альтернатива) SECURITY DEFINER RPC для лендинга курса
-- ============================================================
-- Если не хотите открывать весь user_profiles для anon — используйте
-- эту функцию вместо прямых запросов из landing page.
-- Возвращает JSON с данными курса + автора для опубликованного курса.
-- search_path зафиксирован (Supabase Security Advisor требование).

create or replace function public.get_course_landing(
  p_author_slug text,
  p_course_slug text
)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_result json;
begin
  select json_build_object(
    'course', row_to_json(c.*),
    'author', json_build_object(
      'user_id', up.user_id,
      'display_name', up.display_name,
      'avatar_url', up.avatar_url
    )
  )
  into v_result
  from public.user_profiles up
  join public.courses c on c.author_user_id = up.user_id
  where up.slug = p_author_slug
    and c.slug = p_course_slug
    and c.status = 'published';

  return v_result;
end;
$$;

-- Доступно для anon и authenticated
grant execute on function public.get_course_landing(text, text) to anon, authenticated;
