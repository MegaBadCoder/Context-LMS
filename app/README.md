# LMS — стартовый MVP (Nuxt 4 + SSR)

Nuxt 4 (Vue 3 + Vite + Nitro SSR) + TypeScript + Tailwind v4 + shadcn-vue + Supabase (`@nuxtjs/supabase`).

Текущая итерация: авторизация (email/password с подтверждением по почте) и страница профиля с возможностью сменить аватар, фоновый баннер и имя для отображения. SSR оставлен включённым — публичные страницы блога авторов (следующие итерации) будут индексироваться поисковиками.

## Что нужно сделать перед запуском

### 1. Создать проект в Supabase

1. Зайти в [supabase.com](https://supabase.com/dashboard), создать новый проект.
2. **Dashboard → Settings → API:** скопировать `Project URL` и `anon public` ключ.
3. **Dashboard → Authentication → Providers → Email:** оставить «Confirm email» включённым — после регистрации Supabase отправит письмо со ссылкой, по которой пользователь попадёт обратно на `/confirm`.
4. **Dashboard → Authentication → URL Configuration → Redirect URLs:** добавить `http://localhost:3000/confirm` (для email-callback).

### 2. Применить схему БД

В Dashboard → SQL Editor открыть и выполнить файл [`supabase/migrations/0001_profiles.sql`](supabase/migrations/0001_profiles.sql). Он создаёт:

- таблицу `public.users` — зеркало `auth.users` (`email`, `is_admin`, `created_at`),
- таблицу `public.user_profiles` (1:1 с `users`) с `display_name`, `avatar_url`, `bio`, `slug`, `cover_image`, `is_active`, `author_activated_at`, `updated_at` + триггер `updated_at`,
- таблицу `public.posts` + enum'ы `post_status` (`draft`/`published`/`archived`) и `post_access_level` (`public`/`subscribers`) — UI в этой итерации не делается, схема и RLS заложены сразу,
- триггер `on_auth_user_created` — при регистрации автоматически вставляет строки и в `users`, и в `user_profiles` (`display_name` берётся из `raw_user_meta_data.display_name`, fallback — local-part email'а),
- RLS-политики: пользователь видит свою строку в `users`; `user_profiles` читают все authenticated, пишет каждый только свой; `posts` — публичные опубликованные читают все, автор управляет своими,
- публичные Storage-бакеты `avatars` и `covers` с policy «загружать только в свой `<user_id>/...` каталог».

### 3. Прописать переменные окружения

```sh
cp .env.example .env
```

И подставить в `.env`:

```
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_KEY=<anon public>
```

Модуль `@nuxtjs/supabase` читает их сам — никакого `useRuntimeConfig` или `import.meta.env` руками не требуется.

### 4. Запуск

```sh
npm install
npm run dev
```

Открыть `http://localhost:3000/`. По умолчанию редирект на `/profile`; неавторизованного `@nuxtjs/supabase` сам отбрасывает на `/sign-in` через глобальный middleware (настройка в `nuxt.config.ts`).

## Структура

```
nuxt.config.ts                     # @nuxtjs/supabase, tailwind vite-plugin, redirectOptions
components.json                    # shadcn-vue config (paths через ~/)
types/database.types.ts            # типы users / user_profiles / posts
supabase/migrations/               # SQL для Supabase Dashboard
app/                               # srcDir (Nuxt 4 default)
  app.vue                          # корневой шаблон + Toaster
  assets/css/tailwind.css          # @import tailwindcss + CSS-переменные shadcn
  components/ui/                   # shadcn-vue компоненты (button, input, card, avatar, sonner)
  lib/utils.ts                     # cn() helper
  pages/
    index.vue                      # → /profile
    sign-in.vue                    # форма входа (page meta auth.redirectIfAuthenticated)
    sign-up.vue                    # форма регистрации (исключена из глобального гарда в exclude)
    profile.vue                    # просмотр + редактирование display_name / avatar / cover
    confirm.vue                    # callback для email-confirmation
```

## SSR-режим

По умолчанию все страницы SSR-рендерятся. Для приватного кабинета (`/profile`) это не критично — серверный рендер увидит cookie-сессию через `useSupabaseUser()`. Для публичных страниц (будущая лента блогов) SSR гарантирует, что поисковые роботы получат готовый HTML с title/description/Open Graph (требование ДР по индексируемости).

Если конкретную страницу нужно сделать чисто клиентской — добавь `definePageMeta({ ssr: false })`.

## Не входит в этот MVP

- OAuth-провайдеры (Google/VK).
- Восстановление пароля.
- Темизация / dark mode toggle (CSS-переменные уже готовы, не хватает только переключателя).
- LMS-функциональность: курсы, тесты, подписки, лента блогов — следующими итерациями.
