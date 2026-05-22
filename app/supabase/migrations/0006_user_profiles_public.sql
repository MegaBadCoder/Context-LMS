-- Миграция 0006: SECURITY DEFINER RPC для лендинга курса.
--
-- Лендинг `/courses/<authorSlug>/<slug>.vue` (anon-доступен) должен показывать
-- title курса + display_name/avatar автора. Прямой SELECT на user_profiles
-- открывал бы anon'у внутренние поля (is_active, author_activated_at, updated_at).
-- RPC возвращает только публично-полезные данные.
--
-- Поэтому: НЕ добавляем `user_profiles public select using (true)` policy.
-- Лендинг вызывает `client.rpc('get_course_landing', {...})`.

-- ============================================================
-- 0. Дроп объектов этой миграции (идемпотентный повторный запуск)
-- ============================================================

drop function if exists public.get_course_landing(text, text) cascade;

-- ============================================================
-- 1. SECURITY DEFINER RPC для лендинга курса
-- ============================================================
-- Возвращает JSON с {course, author} для опубликованного курса.
-- SECURITY DEFINER обходит RLS на user_profiles — функция сама выбирает
-- только публично-разрешённые поля (display_name, avatar_url, user_id).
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

revoke all on function public.get_course_landing(text, text) from public;
grant execute on function public.get_course_landing(text, text) to anon, authenticated;
