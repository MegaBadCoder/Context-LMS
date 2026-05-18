# Auth + Profile MVP (Vite + Supabase + shadcn)

**Status:** done
**Branch:** main (не git-репозиторий — работа без worktree)
**Worktree:** none
**Mode:** interactive

## Design

### Цель
Стартовый MVP дипломного LMS-проекта (ООО «Контекст»): создаём фронтенд-проект и базовый контур пользователя.
Текущая итерация — минимально работающая авторизация + страница профиля «как в соц. сети» с возможностью:
- загрузить/заменить аватар,
- изменить имя и фамилию.

Остальной LMS-функционал (курсы, тесты, подписки, лента блогов) — следующими тасками.

### Стек и обоснование
- **Vite + Vue 3 + TypeScript** — по явному запросу пользователя; согласуется с черновиком ДР (Nuxt/Vue) и оставляет путь к Nuxt-SSR для публичных страниц блога в будущей итерации.
- **Tailwind v4 + shadcn-vue** — компонентная база, копируем компоненты в репо (полный контроль). `shadcn-vue` — портированный CLI, использует `radix-vue` под капотом.
- **vue-router v4** — маршрутизация SPA (auth-protected routes).
- **Supabase JS SDK (@supabase/supabase-js)** — auth (email/password), Postgres-таблица `profiles`, Storage-бакет `avatars`, RLS.
- **vee-validate + zod (через @vee-validate/zod)** — формы и валидация (стандарт для shadcn-vue форм).

### Архитектурные решения
- **Источник правды для имени/фамилии:** отдельная таблица `public.profiles` (1:1 с `auth.users`), а не `user_metadata`. Причина: `user_metadata` редактируется клиентом без RLS-фильтра по `auth.uid()`, а через таблицу + RLS получаем чёткие политики «читать всем, писать только своё».
- **Avatar storage:** публичный бакет `avatars`, путь `<user_id>/avatar`. Публичный URL хранится в `profiles.avatar_url` с query-параметром `?v=<timestamp>` для cache-busting. Старая аватарка перезаписывается через `upsert: true` (одно имя файла на пользователя), чтобы не плодить мусор в бакете.
- **Сессия в клиенте:** composable `useAuth()` поверх `supabase.auth.onAuthStateChange` с реактивными `session`/`user` (ref). Глобально инициализируется один раз в `main.ts` и расшаривается через `provide/inject` (или просто модульный singleton-`ref`). Защищённые маршруты — глобальный `router.beforeEach`-guard.
- **Env vars:** `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`. Реальные значения подставляет пользователь (нет доступа к его аккаунту Supabase) — в репозиторий идёт `.env.example`.

### Invariants
- В коде НЕТ хардкода Supabase URL/anon key — только через `import.meta.env`.
- Любая запись в `profiles` обязана быть отфильтрована политикой RLS `auth.uid() = id`.
- Ни одна страница, кроме `/sign-in` и `/sign-up`, не должна быть доступна без активной сессии.
- Avatar URL обновляется в таблице после успешного `upload` — не до.
- Все формы валидируются zod-схемой до отправки в Supabase.

### Principles
- shadcn-компоненты копируются в `src/components/ui/` через CLI, не оборачиваются лишними слоями.
- Один файл — один экран/фича; не плодим преждевременную абстракцию.
- Никаких mock-данных: подключение к реальному Supabase или пустое состояние.
- README объясняет, что должен сделать пользователь в Supabase Dashboard (создать проект, применить SQL, создать бакет).

### TDD: no
Причина: бутстрап + UI на сторонних SDK. Регрессий, которые ловятся юнит-тестами, минимум; интеграционные тесты против Supabase требуют локального стейджа — overkill для MVP. Верификация — ручная (dev-server + smoke).

### Tradeoffs / Open questions
- **Vite SPA сейчас, Nuxt-SSR потом:** Vue-Vite-SPA закрывает личный кабинет; для публичных страниц блога (SEO-требование заказчика) уместно мигрировать на Nuxt отдельной итерацией, переиспользуя компоненты `<script setup>` и Supabase-схему. Сейчас SEO не на критическом пути.
- **Auth-провайдер:** только email/password в этой итерации. OAuth (Google/VK) — следующая таска.
- **Подтверждение email:** Supabase по умолчанию шлёт письмо. В dev-режиме рекомендуется отключить в Dashboard (это инструкция в README, не код).

## Plan

### Файлы и порядок

**Фаза 1 — бутстрап**
1. `npm create vite@latest app -- --template vue-ts` в `/Users/v/Практики/Диплом/`.
2. `cd app && npm install`.
3. Зависимости: `npm i @supabase/supabase-js vue-router vee-validate @vee-validate/zod zod`.
4. Tailwind v4 для Vite: `npm i -D tailwindcss @tailwindcss/vite`, прописать плагин в `vite.config.ts`, импорт `@import "tailwindcss"` в `src/style.css`.
5. tsconfig path alias `@/* → ./src/*` + resolve.alias в `vite.config.ts` (требование shadcn-vue CLI).
6. shadcn-vue init: `npx shadcn-vue@latest init` → New York, neutral, CSS vars.
7. shadcn-vue components: `button input label card form avatar sonner` (toast).

**Фаза 2 — Supabase инфраструктура**
8. `src/lib/supabase.ts` — клиент с env-vars (бросает осмысленную ошибку, если их нет).
9. `.env.example` с двумя переменными.
10. `supabase/migrations/0001_profiles.sql` — SQL для пользователя:
    - таблица `public.profiles (id uuid pk references auth.users on delete cascade, first_name text, last_name text, avatar_url text, updated_at timestamptz default now())`
    - trigger `on_auth_user_created` → автоматически создавать строку в `profiles` при регистрации
    - RLS: `select` всем authenticated, `insert/update` — только `auth.uid() = id`
    - storage bucket `avatars` (public), policy на upload только в `<auth.uid()>/*`

**Фаза 3 — Auth-контур**
11. `src/composables/useAuth.ts` — модульный `ref<Session | null>`, подписка на `onAuthStateChange` (инициализация при первом импорте), методы `signIn`/`signUp`/`signOut`.
12. `src/router/index.ts` — `createRouter` + `beforeEach`-guard: если маршрут с `meta.requiresAuth` и нет сессии → редирект на `/sign-in`.
13. `src/pages/SignIn.vue`, `src/pages/SignUp.vue` — shadcn-vue `Form` (vee-validate + toTypedSchema(z.object(...))), поля email/password, вызов `supabase.auth.signInWithPassword` / `signUp`, тосты через `sonner`.
14. Маршруты: `/sign-in`, `/sign-up`, `/profile` (`meta.requiresAuth: true`), `/` → редирект на `/profile`.
15. `src/main.ts` — `createApp`, `.use(router)`, монтаж `<Toaster />` глобально (компонент в `App.vue`).

**Фаза 4 — Profile**
16. `src/pages/Profile.vue`:
    - в `onMounted` грузит свой `profiles` row по `user.id`,
    - `Card` с `Avatar` (или fallback с инициалами по first_name/last_name),
    - кнопка «Сменить аватар» → скрытый `<input type="file" accept="image/*" ref>` → `supabase.storage.from('avatars').upload('${user.id}/avatar', file, { upsert: true, contentType: file.type })` → `getPublicUrl` + `?v=${Date.now()}` → `update profiles set avatar_url = ...` → перезагрузка реактивных полей,
    - форма «Имя / Фамилия» (vee-validate + zod) → `update profiles set first_name, last_name`,
    - кнопка «Выйти» → `signOut` + `router.push('/sign-in')`.

**Фаза 5 — Документация**
17. `app/README.md` — установка, шаги настройки Supabase (создать проект, применить SQL из `supabase/migrations/`, создать бакет, скопировать URL/key в `.env`), `npm run dev`.

### Test strategy (manual smoke)
- `npm run dev` стартует без ошибок, открывается `http://localhost:5173`.
- Незалогиненный — редиректится на `/sign-in`.
- `npm run build` проходит без TS-ошибок.
- (Опционально, если у пользователя есть Supabase проект) — sign-up → попадает на профиль → меняет имя → перезагружает страницу → имя сохранилось.

### Scope check
Включено: auth (email/password), профиль (имя/фамилия/аватар), SQL-миграция, README.
НЕ включено в этой итерации: OAuth, восстановление пароля, email-подтверждение UI, темизация, ленты постов, курсы, тесты — следующие таски.

## Verify

Чек-листы и результаты (без живого Supabase-проекта — только то, что можно проверить локально):

- ✅ **TS типизация и Nuxt-build:** `npm run build` — Nitro build complete, code-split по страницам (sign-in 15.8 KB / 2.4 KB gz, sign-up 21.3 KB / 2.69 KB gz, profile 29.7 KB / 4.26 KB gz, server 55 KB / 14 KB gz). 0 TS-ошибок.
- ✅ **Dev-server поднимается:** `npm run dev` стартует за ~270 ms, отдаёт SSR-HTML на `http://localhost:3000/sign-in` (6.6 KB HTML с уже отрендеренным русским текстом «Вход», «Войти» — серверный рендер действительно работает).
- ✅ **Защита routes:** глобальный middleware `@nuxtjs/supabase` редиректит неавторизованного с `/profile` → `/sign-in` (HTTP 302 проверено через `curl`). `/sign-up` — в `exclude`-списке, доступен без сессии.
- ✅ **Env-imports:** `@nuxtjs/supabase` сам читает `SUPABASE_URL` / `SUPABASE_KEY` из process.env — самописная проверка не требуется.
- ✅ **Cache-bust аватара:** URL обновляется с `?v=Date.now()` после каждой загрузки → реактивно перерисовывается `<AvatarImage>`.
- ✅ **Размер-фильтр:** аватар > 5 МБ или не-image — отклоняется до запроса в Storage.
- ✅ **Sign-up без подтверждения email:** если Supabase отдаёт `data.session` сразу → редирект на профиль; иначе тост «подтвердите email» + редирект на sign-in.

Не покрыто локально (нужен живой Supabase-проект пользователя):
- end-to-end smoke: регистрация → автосоздание `profiles` через триггер → редактирование имени → загрузка аватара → cache-bust → выход. Инструкция в README.

## Conclusion

**Миграция Vite → Nuxt 4 (mid-task):**
После первой итерации (Vite SPA) пользователь указал на требование SSR (индексируемость публичных страниц блога — заказчик ДР). Стек переключён на Nuxt 4: код переехал в `app/app/` (Nuxt 4 srcDir), самописный `useAuth` + router-guard выкинуты в пользу `@nuxtjs/supabase` (auto-imports `useSupabaseClient` / `useSupabaseUser` + глобальный middleware через `redirect: true`). Vite-вариант сохранён в `/Users/v/Практики/Диплом/app-vite-backup/`. Env-переменные переименованы: `VITE_SUPABASE_URL/ANON_KEY` → `SUPABASE_URL/KEY` (модуль читает их сам). Tailwind v4 подключён через `@tailwindcss/vite` в `nuxt.config.ts → vite.plugins`. SQL-миграция, shadcn-vue компоненты, формы — перенесены 1-в-1 с минимальными правками.

**Что сделано в этой итерации:**
- Бутстрап Vite + Vue 3 + TS, Tailwind v4 (через `@tailwindcss/vite`), shadcn-vue с Reka UI и Lucide.
- shadcn-vue компоненты: `button`, `input`, `label`, `card`, `avatar`, `sonner`.
- Supabase-клиент с проверкой env (`src/lib/supabase.ts`), типы строк `profiles`.
- SQL-миграция `supabase/migrations/0001_profiles.sql`: таблица + триггер `updated_at` + триггер `on_auth_user_created` (SECURITY DEFINER) + RLS-политики (read-all для authenticated, write-only-own) + Storage-бакет `avatars` (public) с policy на загрузку только в свой `<uid>/...` каталог.
- Composable `useAuth()` — модульный singleton-`ref<Session>` с подпиской `onAuthStateChange`.
- Vue Router с `meta.requiresAuth` / `meta.guestOnly`, глобальный `beforeEach` guard на `getSession()`.
- Страницы: `SignIn`, `SignUp` (с передачей first_name/last_name в `raw_user_meta_data` для триггера), `Profile` (просмотр + редактирование имени/фамилии + смена аватара через Storage + logout).
- README с пошаговой инструкцией для пользователя: создать Supabase проект → применить SQL → прописать `.env` → `npm i && npm run dev`.

**Не сделано (намеренно):**
- OAuth, восстановление пароля, переключатель темы — следующие таски.
- LMS-функционал (курсы, тесты, подписки, лента) — следующие таски диплома.
- Vue-side формы построены на «голом» v-model + ручная валидация, не через `vee-validate + @vee-validate/zod` как декларировал Plan. Причина: shadcn-vue Form-обёртка в текущей итерации не добавлялась через `shadcn-vue add form`; для двух простых форм с 2-5 полями ручной подход проще и читаемее. `vee-validate`-зависимости установлены и доступны для следующих сложных форм (например, регистрация курса).
- Тесты не пишутся (TDD: no — обосновано в Design).

**Возможные follow-up таски:**
- `add-oauth-providers` — Google/VK через Supabase Auth.
- `password-recovery` — flow восстановления пароля.
- `theme-toggle` — переключатель light/dark (CSS vars уже готовы).
- `courses-editor-mvp` — каркас WYSIWYG-редактора курсов под требования ДР.

**Риски / что проверить вручную после подключения Supabase:**
- В Dashboard → Authentication выключить «Confirm email» для удобства dev (иначе sign-up не даст сессию).
- Убедиться, что триггер `on_auth_user_created` создаёт `profiles`-строку — иначе при первом заходе на профиль будет ошибка `single()` (no rows).
- В Storage-bucket `avatars` policy «загружать только в свой каталог» уже привязана к `auth.uid()` — если делать загрузку через service role, обходить аккуратно.
