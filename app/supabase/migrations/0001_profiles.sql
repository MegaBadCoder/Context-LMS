-- Auth + Profile + Posts schema.
-- Применяется в Supabase Dashboard → SQL Editor.

-- 0. Дроп старой схемы (если кто-то накатывал предыдущую версию миграции)
drop trigger if exists on_auth_user_created on auth.users;
drop function if exists public.handle_new_user();
drop table if exists public.posts cascade;
drop table if exists public.user_profiles cascade;
drop table if exists public.users cascade;
drop table if exists public.profiles cascade;

-- 1. Зеркало auth.users
create table public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

-- 2. Профиль пользователя (1:1 с public.users)
create table public.user_profiles (
  user_id uuid primary key references public.users (id) on delete cascade,
  display_name text not null,
  avatar_url text,
  bio text,
  slug text unique,
  cover_image text,
  is_active boolean not null default true,
  author_activated_at timestamptz,
  updated_at timestamptz not null default now()
);

-- 3. Enums для posts
do $$ begin
  create type public.post_status as enum ('draft', 'published', 'archived');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.post_access_level as enum ('public', 'subscribers');
exception when duplicate_object then null; end $$;

-- 4. Посты (UI в этой итерации не делается, схема и RLS закладываем сразу)
create table public.posts (
  id uuid primary key default gen_random_uuid(),
  author_user_id uuid not null references public.users (id) on delete cascade,
  title text not null,
  slug text not null unique,
  excerpt text,
  content_json jsonb,
  cover_image text,
  status public.post_status not null default 'draft',
  access_level public.post_access_level not null default 'public',
  published_at timestamptz,
  meta_title text,
  meta_description text,
  og_image text,
  views_count int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists posts_author_user_id_idx on public.posts (author_user_id);
create index if not exists posts_status_access_idx on public.posts (status, access_level);

-- 5. Триггер updated_at
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger user_profiles_set_updated_at
  before update on public.user_profiles
  for each row execute function public.set_updated_at();

create trigger posts_set_updated_at
  before update on public.posts
  for each row execute function public.set_updated_at();

-- 6. Автосоздание users + user_profiles при регистрации
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.users (id, email)
  values (new.id, new.email);

  insert into public.user_profiles (user_id, display_name)
  values (
    new.id,
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
      split_part(new.email, '@', 1)
    )
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 7. RLS

-- 7.1 users: пользователь видит свою строку. Write — только через триггер.
alter table public.users enable row level security;

create policy "users select self"
  on public.users for select
  to authenticated
  using (auth.uid() = id);

-- 7.2 user_profiles: читать могут все authenticated (нужно для будущих публичных авторских страниц),
-- писать — только свой профиль.
alter table public.user_profiles enable row level security;

create policy "user_profiles are viewable by authenticated"
  on public.user_profiles for select
  to authenticated
  using (true);

create policy "users insert own user_profile"
  on public.user_profiles for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "users update own user_profile"
  on public.user_profiles for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 7.3 posts: публичные опубликованные читают все; автор управляет своими.
alter table public.posts enable row level security;

create policy "posts public read"
  on public.posts for select
  to anon, authenticated
  using (status = 'published' and access_level = 'public');

create policy "posts author read own"
  on public.posts for select
  to authenticated
  using (auth.uid() = author_user_id);

create policy "posts author insert"
  on public.posts for insert
  to authenticated
  with check (auth.uid() = author_user_id);

create policy "posts author update"
  on public.posts for update
  to authenticated
  using (auth.uid() = author_user_id)
  with check (auth.uid() = author_user_id);

create policy "posts author delete"
  on public.posts for delete
  to authenticated
  using (auth.uid() = author_user_id);

-- 8. Storage: бакеты avatars и covers (public). Путь — <auth.uid()>/...
insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('covers', 'covers', true)
on conflict (id) do nothing;

drop policy if exists "avatars are publicly readable" on storage.objects;
create policy "avatars are publicly readable"
  on storage.objects for select
  using (bucket_id = 'avatars');

drop policy if exists "users upload own avatar" on storage.objects;
create policy "users upload own avatar"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "users update own avatar" on storage.objects;
create policy "users update own avatar"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "users delete own avatar" on storage.objects;
create policy "users delete own avatar"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "covers are publicly readable" on storage.objects;
create policy "covers are publicly readable"
  on storage.objects for select
  using (bucket_id = 'covers');

drop policy if exists "users upload own cover" on storage.objects;
create policy "users upload own cover"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'covers'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "users update own cover" on storage.objects;
create policy "users update own cover"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'covers'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "users delete own cover" on storage.objects;
create policy "users delete own cover"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'covers'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
