# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Repository layout

The repo root **is** a git repository (init'd during the `studio-tests-author` task). The actual application lives in `app/` (a Nuxt 4 project). Run all npm/build commands from inside `app/`, not from the repo root.

Other top-level directories (`Методические указания…`, `Практики`, `ИСиП…`, `Пример задания ДЭ`, `Содержание-ДР-и-требования.md`) are diploma-project source materials — Russian-language coursework, not code. Ignore them unless the user explicitly references them.

`docs/tasks/` holds historical ultrapack task files (Design/Plan/Verify notes). They describe past work and may reference a Vite SPA setup that has since been migrated to Nuxt — trust `app/` over the task files when they disagree.

## Stack

- **Nuxt 4** (Vue 3 + Vite + Nitro SSR) with TypeScript. SSR is **on by default** — public pages must render server-side for SEO (diploma requirement). For client-only pages add `definePageMeta({ ssr: false })`.
- **Tailwind v4** via the `@tailwindcss/vite` plugin (not PostCSS). CSS entry: `app/assets/css/tailwind.css`.
- **shadcn-vue** (style: new-york, baseColor: neutral, CSS vars). Components are copied into `app/components/ui/` and are excluded from Nuxt's auto-import (`nuxt.config.ts` → `components.ignore: ['**/ui/**']`) — you must `import` them explicitly. Non-UI components in `app/components/` *are* auto-imported, but FSD slices below are not (see next bullet).
- **FSD layout** under `app/app/`: `shared/` (`lib`, `ui`), `entities/<name>/{model,api,ui}`, `features/<name>/{model,api,ui}`, `widgets/<name>/ui`, and Nuxt `pages/` plays the FSD-pages role. Dependency direction is one-way: `shared ← entities ← features ← widgets ← pages`. Imports between slices go through each slice's `index.ts` barrel; no Nuxt auto-import is configured for these directories.
- **Pinia** (`@pinia/nuxt`) for cross-component state. Stores live in `entities/<name>/model/store.ts` and are imported explicitly. `useSupabaseClient`/`useSupabaseUser` may be called inside store actions and `api/*.ts` (via `#imports` for plain `.ts`), but never inside `pages/**` or `ui/*.vue` of an entity/feature/widget.
- **`@nuxtjs/supabase`** for auth/db/storage. Reads `SUPABASE_URL` / `SUPABASE_KEY` from `.env` directly — do **not** use `useRuntimeConfig()` or `import.meta.env` for these.
- **vue-sonner** for toasts (`<Toaster />` mounted in `app.vue`); **lucide-vue-next** for icons.
- **`sortablejs` + `@vueuse/integrations/useSortable`** for drag-and-drop — typed wrapper at `~/shared/lib/sortable.ts`.

## Commands

All from `app/`:

```sh
npm install        # also runs `nuxt prepare` via postinstall
npm run dev        # dev server on http://localhost:3000
npm run build      # production build (Nitro server)
npm run preview    # serve the build locally
npm run generate   # static prerender (not the default deploy target)
```

Tests run via Vitest: `npm test` (run-once) or `npm run test:watch`. Tests live next to source as `*.test.ts` (currently only `shared/lib/*.test.ts` — UI юниты намеренно untested). No lint or format script. Type-checking is delegated to Nuxt's generated tsconfig project references — `npx nuxt typecheck`.

**E2E через Playwright:** `tests/e2e/*.spec.ts` запускаются через `npx playwright test`. Setup-проект `auth.setup.ts` логинится через `E2E_EMAIL` / `E2E_PASSWORD` из `.env` и сохраняет storage state в `tests/.auth/user.json` (gitignored). По умолчанию playwright поднимает `npm run dev` сам (`webServer` в `playwright.config.ts`); если порт 3000 занят, передавай `E2E_BASE_URL=http://localhost:3001`. Для верификации UI-фаз пиши тесты в этом стиле — реальные регрессии ловятся, ручной браузерный smoke не масштабируется.

## Path aliases (important — easy to get wrong)

Nuxt 4 uses `app/` as `srcDir`, so the aliases shift one level vs. Nuxt 3:

- `~/` and `@/` → `app/` (e.g. `~/components/ui/button`, `~/lib/utils`)
- `~~/` and `@@/` → repo root of the Nuxt project, i.e. `app/` parent files like `types/`, `supabase/`. Example: `import type { Profile } from '~~/types/database.types'`.

The double-tilde for `types/` is intentional and matches `nuxt.config.ts` (`supabase.types: '~~/types/database.types.ts'`).

## Auth & route protection

`@nuxtjs/supabase` installs a global middleware that redirects unauthenticated users to `/sign-in`. Configured in `nuxt.config.ts`:

- `redirectOptions.login = '/sign-in'`
- `redirectOptions.callback = '/confirm'` — OAuth / email-confirmation lands here; the page only waits for `useSupabaseUser()` to populate and then navigates to `/profile`.
- `redirectOptions.exclude = ['/sign-up']` — sign-up is the only public page besides sign-in itself. Add to this array (not page-level meta) when introducing new public routes.
- `redirectOptions.cookieRedirect = false`.

`pages/index.vue` redirects to `/profile`. Everything else is protected by default.

## Data model

Migrations live in `app/supabase/migrations/` and are **applied manually** in Supabase Dashboard → SQL Editor. Run them in numeric order. Each migration is self-contained and re-runnable (starts with `drop ... cascade` of its own objects).

`0001_profiles.sql` — users, profiles, posts. Sets up:

- `public.users` — mirror of `auth.users` (1:1, cascade delete): `email`, `is_admin`, `created_at`. Read-only from client (write via trigger).
- `public.user_profiles` — 1:1 with `public.users` (`user_id` PK+FK): `display_name` (NOT NULL), `avatar_url`, `bio`, `slug` (unique), `cover_image`, `is_active`, `author_activated_at`, `updated_at`. Has an `updated_at` trigger.
- `public.posts` — author content (not wired into UI yet, but schema + RLS are live): FK `author_user_id → users.id`, enums `post_status` (`draft`/`published`/`archived`) and `post_access_level` (`public`/`subscribers`).
- `on_auth_user_created` trigger inserts rows into **both** `users` and `user_profiles` on signup. `display_name` comes from `raw_user_meta_data->>'display_name'` with fallback to `split_part(email, '@', 1)`. This is why `sign-up.vue` passes `options.data: { display_name }` to `auth.signUp` — do **not** insert into these tables from the client.
- RLS:
  - `users`: select own row only.
  - `user_profiles`: select = any authenticated; insert/update = `auth.uid() = user_id`.
  - `posts`: select = published+public OR own; insert/update/delete = `auth.uid() = author_user_id`.
- Public storage buckets `avatars` and `covers`. Per-user folder policy on both: a user can only write to `<auth.uid()>/...`.

**Avatar / cover convention:** file paths are `${userId}/avatar` and `${userId}/cover` (one file per user per kind, no extension in the path). Re-uploads use `upsert: true`. The public URLs stored in `user_profiles.avatar_url` / `user_profiles.cover_image` always have a `?v=${Date.now()}` cache-buster appended — when changing upload code, preserve that pattern or stale images will be served from CDN.

**Source of truth for display name:** `user_profiles.display_name`, not `auth.users.user_metadata`. Don't read names from `useSupabaseUser()`.

`0002_tests.sql` — tests module schema (`test_folders`, `tests`, `test_questions`, `test_answer_options`, `test_match_pairs`, `test_attempts`, `test_attempt_answers`), enums `question_type` / `test_show_answers_mode`, `tests_folder_owner_check` trigger guaranteeing `tests.folder_id` always points at a folder owned by the same author. RLS lets authors `for all` on their own rows. The `is_active` column on `test_questions` is a deliberate addition not present in `schema.dbml` — required by brief sections 4.4 and 8 for question hiding.

`0003_security_hardening.sql` — устраняет предупреждения Supabase Security Advisor после 0001/0002: фиксирует `search_path = public` у триггерных функций, отзывает execute на `handle_new_user()` у public/anon/authenticated, дропает избыточные public-select политики на storage-бакетах `avatars`/`covers` (публичные бакеты раздают по URL без обращения к `storage.objects`).

`0004_courses.sql` — courses module schema (`courses`, `course_sections`, `lessons`, `test_assignments`, `course_enrollments`, `lesson_progress`), enums `course_status` / `enrollment_status` / `lesson_progress_status`. Хранит весь иерархический контент курса автора и прогресс учеников. **Триггеры:** `test_assignments_owner_check` — `tests.author_user_id` обязан совпадать с владельцем курса/раздела/урока, к которому привязан assignment; `test_attempts_link_immutable` — `assignment_id`/`enrollment_id` нельзя менять после INSERT; `course_enrollments_link_immutable` — `user_id`/`course_id` тоже immutable после INSERT. **`test_attempts` RLS переписан** на два режима: preview (оба FK NULL, только автор теста, для UI студии) и real (оба FK NOT NULL, через активный enrollment, для прохождения курса) — старые политики 0002 удалены, новые поднимают INSERT/UPDATE отдельно для каждого режима. **Storage:** новые публичные бакеты `course-covers` и `lesson-images` с per-user folder policy без public-select (паттерн 0003). **Pricing / subscriptions намеренно отложены** — все курсы implicitly free, нет `course_access_type` enum, `required_tier_id` / `price_kopecks` отсутствуют. Появятся отдельной миграцией (`pricing-mvp` / `subscriptions-mvp`) когда подключим оплату.

`0005_courses_public_rls.sql` — расширяет RLS для student-flow: anon + authenticated select на `course_sections` (если course `status = 'published'`) и `lessons` (если parent course published И `lessons.is_published = true`); authenticated-only select на `test_assignments` + `tests` + `test_questions` (только `is_active`) + `test_answer_options` + `test_match_pairs` для enrolled-учеников. Helper-функция `enrolled_test_ids()` обязательно **SECURITY DEFINER** — иначе политика на tests рекурсивно вызывает `test_assignments author all` (0002), который ссылается обратно на tests → infinite-recursion (Postgres 42P17). search_path фиксирован; execute grant authenticated only.

`0006_user_profiles_public.sql` — anon-доступный SECURITY DEFINER RPC `get_course_landing(author_slug, course_slug)` для лендинга `/courses/[authorSlug]/[slug].vue`. Возвращает JSON `{course, author: {user_id, display_name, avatar_url}}` для published-курса; не открывает остальные `user_profiles` колонки (`is_active`, `author_activated_at`, etc.). **НЕ добавляем** `user_profiles public select using(true)` — широкая policy утечёт внутренние флаги.

## Conventions

- UI strings, comments, and toasts are in **Russian**. New user-facing copy should match. The user also writes in Russian — respond in Russian.
- The DB row types (`User`, `UserProfile`, `Post`, `TestFolder`, `Test`, `TestQuestion`, `TestAnswerOption`, `TestMatchPair`, `TestAttempt`, `TestAttemptAnswer`, `Course`, `CourseSection`, `Lesson`, `TestAssignment`, `CourseEnrollment`, `LessonProgress`), enum aliases (`QuestionType`, `TestShowAnswersMode`, `PostStatus`, `PostAccessLevel`, `CourseStatus`, `EnrollmentStatus`, `LessonProgressStatus`), `ResponseData` (the `test_attempt_answers.response_data` discriminated union), and the `Database` type live in `types/database.types.ts` (hand-written, not generated from Supabase CLI). If you add columns or enum variants, update both the SQL migration and this file.
- Forms use plain `ref`s + manual validation, not vee-validate/zod. The earlier task design called for vee-validate, but the actual implementation is simpler — don't reintroduce the dependency without a reason.
- `defineNuxtConfig` and Nuxt auto-imports (`ref`, `computed`, `useSupabaseClient`, `useSupabaseUser`, `navigateTo`, `onMounted`, `watch`) are available without import. shadcn-vue UI components are **not** auto-imported (see Stack section).

## Supabase Dashboard setup (one-time, by the user)

The README in `app/` is authoritative. Quick reminder for context: user must create a Supabase project, copy `Project URL` + `anon public` key into `app/.env` as `SUPABASE_URL` / `SUPABASE_KEY`, add `http://localhost:3000/confirm` to redirect URLs, optionally disable "Confirm email" in dev, and run the migration SQL. You can't do these steps for the user.
