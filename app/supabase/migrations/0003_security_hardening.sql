-- Миграция 0003: устранение предупреждений Supabase Security Advisor
-- после миграций 0001/0002. Применяется в Supabase Dashboard → SQL Editor
-- или через MCP. Идемпотентна (только CREATE OR REPLACE / REVOKE / DROP POLICY).

-- ============================================================
-- 1. Фиксируем search_path у триггерных функций
-- ============================================================
-- Без явного search_path функция, помеченная как SECURITY DEFINER,
-- уязвима к захвату через временные схемы. Здесь функции SECURITY INVOKER,
-- но фиксация всё равно убирает лишний риск и тушит advisor.

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.tests_folder_owner_check()
returns trigger
language plpgsql
set search_path = public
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

-- ============================================================
-- 2. handle_new_user не должна вызываться через REST
-- ============================================================
-- Функция выполняется только как AFTER INSERT trigger на auth.users
-- (security definer). Триггер вызывается под суперюзером и не зависит
-- от прав роли, поэтому REVOKE безопасен.

revoke execute on function public.handle_new_user() from public;
revoke execute on function public.handle_new_user() from anon;
revoke execute on function public.handle_new_user() from authenticated;

-- ============================================================
-- 3. Убираем broad SELECT на публичных бакетах
-- ============================================================
-- Публичные бакеты раздают объекты по URL /storage/v1/object/public/...
-- без обращения к storage.objects, поэтому SELECT-политика нужна только
-- для list/search API. У нас пути детерминированы (<uid>/avatar и
-- <uid>/cover), листинг с клиента не используется — политику можно убрать.

drop policy if exists "avatars are publicly readable" on storage.objects;
drop policy if exists "covers are publicly readable" on storage.objects;
