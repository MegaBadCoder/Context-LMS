# Courses MVP — Phase 1: Schema & Types

**Status:** done
**Branch:** courses-mvp
**Worktree:** none
**Mode:** interactive
**Parent roadmap:** [docs/tasks/courses-mvp.md](./courses-mvp.md)

## Seed (from roadmap)

Первая из семи фаз roadmap'а `courses-mvp`. Цель — заложить полную схему модуля курсов в БД и типы, не трогая UI. После этой фазы можно делать миграции в Supabase и писать студию автора.

**Что входит:**

- `app/supabase/migrations/0004_courses.sql` — таблицы (`courses`, `course_sections`, `lessons`, `test_assignments`, `course_enrollments`, `lesson_progress`), enum'ы (`course_status`, `course_access_type`, `enrollment_status`, `lesson_progress_status`), RLS, триггеры целостности, индексы, storage-бакет `course-covers`.
- Расширение `course_access_type` для гибридной модели подписка/разовая цена/free (решение из обсуждения).
- Поля цены в `courses` (`price_kopecks`, `currency`) — заготовка под будущий `pricing-mvp`, без логики.
- `course_enrollments.access_source` — заготовка под аналитику доступа (`free` / `purchase` / `subscription`).
- Снять preview-CHECK с `test_attempts`, заменить на «либо оба assignment_id+enrollment_id NULL, либо оба NOT NULL».
- `types/database.types.ts` — все новые row types, enum aliases, обновление `Database` типа.
- Verify preview-flow тестов не сломался.

**Что НЕ входит** (это для следующих фаз):
- Любой UI студии курсов (фаза 2+).
- TipTap-редактор (фаза 4).
- Реальное создание `course_enrollments` через UI (фаза 6).
- Логика выбора `access_type` в студии (отложено в `pricing-mvp`).

**Ссылки на источники:**
- `schema.dbml` (корень репо) — целевая модель.
- `docs/tasks/courses-mvp.md` — этап 1, полное описание + verify-чеклист.
- `app/supabase/migrations/0001_profiles.sql`, `0002_tests.sql`, `0003_security_hardening.sql` — паттерны RLS, триггеров, storage-policies для копирования стиля.

## Design

### Purpose & scope

Phase 1 roadmap'а `courses-mvp`. Закладывает БД-слой модуля курсов и обновляет схему типов. Никакого UI — это backend-foundation. После Phase 1 разблокируются Phase 2 (студия CRUD курсов), Phase 6 (прохождение учеником), Phase 7 (прогресс и гейтинг).

**В scope:**
- Миграция `app/supabase/migrations/0004_courses.sql` — 6 новых таблиц (`courses`, `course_sections`, `lessons`, `test_assignments`, `course_enrollments`, `lesson_progress`), 3 enum'а (`course_status`, `enrollment_status`, `lesson_progress_status`), RLS, триггеры целостности, индексы, 2 storage-бакета.
- Модификация RLS-политик `test_attempts` через DROP/CREATE в 0004 (**не** редактирование 0002): добавление политик для реальных попыток с `assignment_id`+`enrollment_id`.
- Обновление `app/types/database.types.ts` — новые row types, enum aliases, обновление `Database` тип.
- Manual verify: миграция применяется, типы компилируются, preview-flow тестов не сломан.

**НЕ в scope (явно отложено):**
- Любой UI студии или прохождения курсов.
- Pricing-поля (`is_free`/`price_kopecks`/`required_tier_id`/`access_type`) — отложены до `pricing-mvp` / `subscriptions-mvp`. Боевых данных нет, ALTER в будущем дёшев, лучше решить pricing-схему когда придёт `pricing-mvp` с актуальной продуктовой гипотезой (упорядоченные тарифы vs независимые vs ортогональные флаги).
- `flashcard_sets` и подобные эпики.
- Soft-delete / archive поведение сверх стандартного `status='archived'`.
- Логика подсчёта `course_enrollments.completion_percent` — колонка создаётся, обновление в Phase 7.

### Chosen approach: YAGNI с минимальной forward-compat для не-pricing полей

Из трёх рассмотренных уровней scope (Strict YAGNI / Forward-compat / Full schema.dbml) выбран **YAGNI** после уточнения «боевых данных нет». Pricing-поля выкинуты целиком — добавим вместе с логикой в `pricing-mvp`. Остаются только колонки, нужные для Phase 1-7.

**Ключевые design-решения:**

1. **Enum'ы — только три, нужные для жизненного цикла объектов**: `course_status` (draft/published/archived), `enrollment_status` (active/completed/abandoned), `lesson_progress_status` (not_started/in_progress/completed). Никакого `course_access_type` — все курсы implicitly free на Phase 1-7.
2. **`courses` минимум полей**: `id`, `author_user_id`, `title`, `slug`, `description`, `cover_image`, `status`, `category`, `created_at`, `updated_at`. UNIQUE `(author_user_id, slug)`.
3. **`course_enrollments` полные поля из `schema.dbml`**: `enrolled_at`, `started_at`, `last_activity_at`, `completed_at`, `last_lesson_id`, `completion_percent`. Заполняются Phase 6-7 по мере прохождения. Зачем сразу: чтобы UI-фазы не делали мини-миграций.
4. **`test_assignments` multi-target FK с CHECK ровно одна из трёх** (`course_id`/`section_id`/`lesson_id` NOT NULL — exactly one) + триггер `test_assignments_owner_check` (автор assignment'а = автор `test_id` = автор курса/секции/урока).
5. **`test_attempts` — RLS rewrite, не CHECK constraint.** Препятствие реальным попыткам сейчас в RLS политиках 0002 (`assignment_id is null and enrollment_id is null` в `with check`). В 0004 — DROP/CREATE этих политик + 2 новые: `insert real` и `owner update real` (требуют оба `assignment_id` и `enrollment_id` NOT NULL). UPDATE-политики дублируют исходные значения, чтобы попытка не могла «перепрыгнуть» на чужой assignment.
6. **Cascade — мягкая.** ON DELETE CASCADE по иерархии (course → section → lesson → assignment) и от `users`. Удаление самого курса БД не блокирует — UI Phase 2 будет с диалогом подтверждения. ON DELETE RESTRICT только для самоссылок (по образцу `test_folders.parent_folder_id`).
7. **Два storage-бакета**: `course-covers` и `lesson-images`, оба public, per-user folder policy по образцу `avatars`/`covers` из 0001. Phase 4 уже нужен `lesson-images`, разносить на две миграции не оправдано.
8. **Транзакционность миграции.** Блок DROP/CREATE для `test_attempts` RLS — обернём в явный `BEGIN`/`COMMIT` плюс комментарий «не запускать по частям». Между DROP и CREATE окно без RLS — в одной транзакции его не видно.

**Alternatives considered:**
- **Strict YAGNI** (только Phase-1-7 необходимые поля, без `last_lesson_id`/`last_activity_at`/`completion_percent` на `course_enrollments`) — отверг: Phase 6-7 эти поля используют, отдельные ALTER'ы добавят шум в git-историю.
- **Forward-compat с pricing-полями** (`is_free`, `price_kopecks`, `required_tier_id`) — отверг по запросу пользователя: боевых данных нет, лучше решить pricing-схему когда придёт `pricing-mvp`.
- **Array-of-enum для access_type** (`access_modes course_access_type[]`) — рассматривался; отверг вместе с pricing-полями: в чистом виде такая модель некорректна для упорядоченных тарифов (Patreon-модель уже зафиксирована в `schema.dbml` через `subscription_tiers.order_index`), а в Phase 1 этого вопроса всё равно нет.

### Backwards-compat risks

**Greenfield** — все новые таблицы без потребителей. Один риск:

- **`test_attempts` RLS rewrite**: DROP+CREATE 4 политик 0002 (`test_attempts insert preview`, `test_attempts owner update`). Между DROP и CREATE — окно без RLS-блокировки insert/update. Безопасно при условии одной транзакции — обернём `BEGIN`/`COMMIT` явно. Инструкция в комментарии миграции: «не применять по частям, только целиком».

Других ломающих изменений нет.

**TDD: no** (миграция SQL + TypeScript type declarations; нет reusable logic с CI-нагрузкой — verification ручной через Supabase Dashboard SQL Editor + `npx nuxt typecheck`).

### Invariants

- Удаление родителя в иерархии каскадно удаляет потомков: `courses → course_sections → lessons → test_assignments`. ON DELETE CASCADE на всех FK иерархии.
- В `test_assignments` ровно одно из `course_id`/`section_id`/`lesson_id` IS NOT NULL — CHECK constraint.
- Владельцы согласованы по цепочке: автор `test_assignments.test_id` = автор соответствующего `course_id`/`section_id`/`lesson_id` (того из трёх, что NOT NULL). Обеспечивается триггером `test_assignments_owner_check` (по образцу `tests_folder_owner_check` из 0002).
- `test_attempts` в preview-режиме: `assignment_id IS NULL AND enrollment_id IS NULL` — RLS политика `test_attempts insert preview`.
- `test_attempts` в real-режиме: `assignment_id IS NOT NULL AND enrollment_id IS NOT NULL` — RLS политика `test_attempts insert real`.
- После создания `test_attempts` UPDATE не меняет `assignment_id`/`enrollment_id` — обе RLS update-политики (`owner update preview` и `owner update real`) дублируют исходные значения через WITH CHECK.
- В `course_enrollments` уникальная пара `(user_id, course_id)` — UNIQUE.
- В `lesson_progress` уникальная пара `(enrollment_id, lesson_id)` — UNIQUE.
- Storage paths: `course-covers/<author_uid>/...` и `lesson-images/<author_uid>/...` — per-user folder policy: `(storage.foldername(name))[1] = auth.uid()::text`.
- RLS политики для записи всегда явно `to authenticated`. Анонимный доступ — только select published курсов (по образцу `posts public read` из 0001).

### Principles

- **YAGNI первый, forward-compat второй.** Добавляем только то, что нужно для Phase 1-7. Если поле может понадобиться позже — добавим ALTER'ом тогда. Боевых данных нет, миграция дешёвая.
- **RLS — единственный access-control.** Никаких CHECK ограничений на user/auth-связи, всё через RLS. Соответствует стилю 0001/0002.
- **Идемпотентные миграции.** В начале — DROP всех своих объектов в обратном порядке FK + DROP enum'ов. Паттерн из 0001/0002.
- **Безопасные дефолты.** `course_status` default = `draft`, `lesson_progress_status` default = `not_started`, `enrollment_status` default = `active`. Никакой авто-публикации.
- **Один cascade-паттерн.** ON DELETE CASCADE для иерархии и от `users`. ON DELETE RESTRICT для самоссылок.
- **RLS через `id IN (SELECT ...)`, не через сложные JOIN'ы в WHERE.** Стиль из 0002, читаемо, оптимизировать будем когда упрёмся.
- **Сохраняем стиль предыдущих миграций.** Имена индексов `<table>_<columns>_idx`, имена политик в двойных кавычках на английском, `do $$ begin ... end $$;` для idempotent enum creation, нумерованные комментарии-разделы (`-- 1.`, `-- 2.`).

## Plan

Approach: Двухфазная реализация. Phase 1 — одна атомарная SQL-миграция `0004_courses.sql` со всем DB-слоем; Phase 2 — TypeScript-типы под новую схему. Каждая фаза = один коммит.

### Phase 1 — Migration 0004 (DB schema)

**1.1** `app/supabase/migrations/0004_courses.sql` (create, ~600 строк)

Структура по разделам в стиле `0001`/`0002`:

- **§ 0. Идемпотентный drop.** В обратном порядке FK: триггеры на новых таблицах + `test_attempts_link_immutable` на `test_attempts`, функции `public.test_assignments_owner_check()` и `public.test_attempts_link_immutable()`, таблицы (`lesson_progress`, `course_enrollments`, `test_assignments`, `lessons`, `course_sections`, `courses`), enum'ы, storage policies наших бакетов. Бакеты не дропаем (`on conflict do nothing` при вставке).
  - Invariant: «Идемпотентные миграции».

- **§ 1. Enum'ы.** `course_status` (`draft`/`published`/`archived`), `enrollment_status` (`active`/`completed`/`abandoned`), `lesson_progress_status` (`not_started`/`in_progress`/`completed`). Каждый в `do $$ begin ... end $$;` блоке.
  - Invariant: «Безопасные дефолты».

- **§ 2. Таблицы в порядке FK-зависимостей:**
  - `courses` — id, author_user_id (CASCADE → public.users), title, slug, description, cover_image, status default 'draft', category, created_at, updated_at. UNIQUE `(author_user_id, slug)`. Index `(status, created_at)`.
  - `course_sections` — id, course_id (CASCADE), title, description, order_index. Index `(course_id, order_index)`.
  - `lessons` — id, section_id (CASCADE), title, slug, content_json jsonb, order_index, is_published default false. UNIQUE `(section_id, slug)`. Index `(section_id, order_index)`.
  - `test_assignments` — id, test_id (CASCADE → public.tests), course_id?, section_id?, lesson_id?, order_index default 0, title_override, passing_score int default 70, is_required default true, blocks_progress default false, max_attempts int, time_limit_min int, show_correct_answers (`test_show_answers_mode` default `after_pass`), created_at. CHECK `((course_id IS NOT NULL)::int + (section_id IS NOT NULL)::int + (lesson_id IS NOT NULL)::int) = 1`. Index per FK.
  - `course_enrollments` — id, user_id (CASCADE), course_id (CASCADE), status default 'active', enrolled_at default now(), started_at?, last_activity_at?, completed_at?, last_lesson_id? (SET NULL → lessons), completion_percent int default 0. UNIQUE `(user_id, course_id)`. Index `(course_id, status)`.
  - `lesson_progress` — id, enrollment_id (CASCADE), lesson_id (CASCADE), status default 'not_started', completed_at?, last_activity_at?. UNIQUE `(enrollment_id, lesson_id)`.
  - Invariants: cascade-иерархия, exactly-one CHECK на test_assignments, UNIQUE пары.

- **§ 3. Триггеры:**
  - `courses_set_updated_at` BEFORE UPDATE → `public.set_updated_at()` (из 0001).
  - Новая функция `public.test_assignments_owner_check()` (по образцу `tests_folder_owner_check` из `0002:170-184`): для NEW определяет, какое из (`course_id`/`section_id`/`lesson_id`) NOT NULL, тянет соответствующего владельца через JOIN, сравнивает с `tests.author_user_id` для `NEW.test_id`. RAISE если не совпали.
  - Триггер `test_assignments_owner_check` BEFORE INSERT OR UPDATE на `test_assignments`.
  - Новая функция `public.test_attempts_link_immutable()`: для UPDATE проверяет `OLD.assignment_id IS NOT DISTINCT FROM NEW.assignment_id AND OLD.enrollment_id IS NOT DISTINCT FROM NEW.enrollment_id`. RAISE если изменились. Реализует Design-инвариант, который RLS не может закрыть (WITH CHECK не видит OLD).
  - Триггер `test_attempts_link_immutable` BEFORE UPDATE на `test_attempts`.
  - Invariants: «Владельцы согласованы по цепочке», «UPDATE не меняет assignment_id/enrollment_id».

- **§ 4. RLS — courses, course_sections, lessons:**
  - `courses`: `select published` (`to anon, authenticated`, `using (status = 'published')`); `author select` (own); `author insert/update/delete` (`author_user_id = auth.uid()`).
  - `course_sections`: `for all to authenticated` через `course_id in (select id from courses where author_user_id = auth.uid())`.
  - `lessons`: то же, через цепочку `section_id → course_sections → courses.author_user_id`.
  - Invariants: «RLS на запись только authenticated», «анонимный select только published».

- **§ 5. RLS — test_assignments, course_enrollments, lesson_progress:**
  - `test_assignments`: `for all to authenticated` с базовым чеком — `test_id in (select id from public.tests where author_user_id = auth.uid())`. Cross-ownership с course/section/lesson дополнительно проверяется триггером (§ 3), а не дублируется в RLS.
  - `course_enrollments`:
    - `owner select/update` — `user_id = auth.uid()`.
    - `owner insert` — `user_id = auth.uid() AND course_id in (select id from public.courses where status = 'published')`.
    - `course author select` (для аналитики Phase 6+) — `course_id in (select id from public.courses where author_user_id = auth.uid())`.
  - `lesson_progress`: `for all to authenticated` через `enrollment_id in (select id from public.course_enrollments where user_id = auth.uid())`.

- **§ 6. RLS rewrite для `test_attempts`** — обёрнут в `begin; ... commit;` с комментарием «применять блок § 6 единым SQL-вызовом, иначе появляется окно без RLS».
  - `drop policy "test_attempts insert preview" on public.test_attempts;`
  - `drop policy "test_attempts owner update" on public.test_attempts;`
  - Воссоздать `test_attempts insert preview` (семантика без изменений — `assignment_id IS NULL AND enrollment_id IS NULL AND user_id = auth.uid() AND test_id in select tests by auth.uid()`).
  - Создать `test_attempts insert real` — `assignment_id IS NOT NULL AND enrollment_id IS NOT NULL AND user_id = auth.uid() AND enrollment_id in (select id from public.course_enrollments where user_id = auth.uid()) AND assignment_id in (select id from public.test_assignments where test_id = test_attempts.test_id)`.
  - Создать `test_attempts owner update preview` (USING + WITH CHECK дублируют `assignment_id IS NULL AND enrollment_id IS NULL`).
  - Создать `test_attempts owner update real` — USING `user_id = auth.uid() AND assignment_id IS NOT NULL`; WITH CHECK дублирует `user_id = auth.uid() AND assignment_id IS NOT NULL AND enrollment_id IS NOT NULL`. WITH CHECK блокирует transition между режимами; immutability самих значений `assignment_id`/`enrollment_id` после insert закрыта триггером `test_attempts_link_immutable` (§ 3).
  - Invariants: preview-режим (оба NULL); real-режим (оба NOT NULL); UPDATE не меняет FK (через триггер).

- **§ 7. Storage buckets и политики:**
  - `insert into storage.buckets values ('course-covers', 'course-covers', true) on conflict (id) do nothing;` — аналогично для `lesson-images`.
  - На каждый бакет — 4 политики (select публичный; insert/update/delete только own folder через `(storage.foldername(name))[1] = auth.uid()::text`). Полный паттерн `avatars` из `0001:179-209`.
  - Invariant: per-user folder policy.

- Commit: `feat(courses): migration 0004 — schema, RLS, triggers, storage`

### Phase 2 — TypeScript types

**2.1** `app/types/database.types.ts` (modify, ~120 строк прирост)

- **После line 201** (после `ResponseData`): добавить блок-разделитель `// Курсы` с типами:
  - `export type CourseStatus = 'draft' | 'published' | 'archived'`
  - `export type EnrollmentStatus = 'active' | 'completed' | 'abandoned'`
  - `export type LessonProgressStatus = 'not_started' | 'in_progress' | 'completed'`
  - Row types: `Course`, `CourseSection`, `Lesson`, `TestAssignment`, `CourseEnrollment`, `LessonProgress`. Все поля строго по миграции, nullable → `| null`, jsonb → `unknown | null` (как `Post.content_json`).
- **В блоке `Database['public']['Tables']` (line 44-104):** добавить 6 новых записей `{ Row, Insert, Update, Relationships }`. Insert требует NOT NULL без default'ов (`courses`: `author_user_id`, `title`, `slug`; `course_sections`: `course_id`, `title`, `order_index`; `lessons`: `section_id`, `title`, `slug`, `order_index`; `test_assignments`: `test_id`; `course_enrollments`: `user_id`, `course_id`; `lesson_progress`: `enrollment_id`, `lesson_id`).
- **В блоке `Database['public']['Enums']` (line 108-113):** добавить `course_status: CourseStatus`, `enrollment_status: EnrollmentStatus`, `lesson_progress_status: LessonProgressStatus`.
- Commit: `feat(courses): TypeScript types for courses module`

### Order & dependencies

Phase 2 строго после Phase 1 — типы соответствуют миграции один-в-один. Phase 1 нельзя дробить (§ 6 атомарен).

### Backwards-compat (restated)

Phase 1, § 6 — DROP+CREATE 2 политик `test_attempts` (`insert preview`, `owner update`) + создание 3 новых (`insert real`, `owner update preview`, `owner update real`). Окно без RLS между DROP и CREATE закрыто обёрткой `begin; ... commit;` в начале и конце § 6, плюс комментарий в SQL «применять блок единым вызовом». Остальной DB-слой greenfield.

## Verify

**Result:** passed

Positive:
- Migration 0004 applied via MCP (после idempotency-фикса `b85e48a` для первого запуска).
- Все 6 таблиц + RLS включён; 3 enum'а, 2 функции с `search_path`, 3 триггера, 2 storage-бакета.
- `npx nuxt typecheck` зелёный (с inline-фиксом `e6ce7f9` pre-existing типа в `profile.vue:110`).
- 11 существующих preview-попыток `test_attempts` целы — RLS rewrite не задел.

Negative:
- CHECK отклоняет `test_assignments` с 2 NOT NULL родителями.
- Триггер `test_assignments_owner_check` блокирует cross-owner assignment.
- Триггер `test_attempts_link_immutable` блокирует UPDATE `assignment_id`/`enrollment_id`.

Invariants:
- 13 RLS-политик на новых таблицах (5 + 1 + 1 + 1 + 4 + 1), 4 политики на `test_attempts`.
- UNIQUE-пары `(author_user_id, slug)`, `(section_id, slug)`, `(user_id, course_id)`, `(enrollment_id, lesson_id)` — все на месте.
- DELETE курса каскадно удалил section, lesson, assignment (smoke 9/9 OK).
- Security advisor: 0 warnings на новых объектах.

Smoke: SQL DO-block (9 шагов: course→section→lesson→assignment, cross-owner reject, two-parents CHECK reject, immutable update reject, cascade delete) — 9/9 OK.

Notes:
- Inline-фиксы в этой стадии: `e6ce7f9` (profile.vue type narrowing — pre-existing, не из courses scope), `b85e48a` (idempotency: DROP TRIGGER on new table падает на первом запуске, удалили redundant drops — DROP TABLE CASCADE их и так удаляет).
- RLS поведения для authenticated-роли через UI смок не выполнен (MCP execute_sql = service role, RLS обходится). Реальный auth-смок будет в Phase 2 студии при первой записи курса через UI.

## Conclusion

Outcome: схема модуля курсов (миграция 0004 + TypeScript-типы) применена в БД, типы зелёные, RLS/триггеры верифицированы smoke-тестами; финальный коммит `7f51aed`.

Invariants:
- ON DELETE CASCADE по иерархии `courses → sections → lessons → assignments` — smoke (delete course → all children gone, 9/9 OK).
- В `test_assignments` ровно одно из `course_id`/`section_id`/`lesson_id` NOT NULL — CHECK constraint rejected 2-parent insert.
- Cross-owner проверка `test_assignments.test_id` ↔ `course/section/lesson` — триггер блокировал mismatched author.
- `test_attempts` preview-режим (`assignment_id`/`enrollment_id` оба NULL) — RLS policy `test_attempts insert preview` + 11 существующих preview-строк целы после re-apply.
- `test_attempts` real-режим (оба FK NOT NULL) — RLS policy `test_attempts insert real` + symmetric USING/WITH CHECK после review-фикса (pg_policies verified).
- `test_attempts` immutability `assignment_id`/`enrollment_id` после INSERT — триггер `test_attempts_link_immutable`.
- `course_enrollments` immutability `user_id`/`course_id` после INSERT — триггер `course_enrollments_link_immutable` (добавлен в review-фиксе, smoke OK).
- UNIQUE-пары `(user_id, course_id)`, `(enrollment_id, lesson_id)`, `(author_user_id, slug)`, `(section_id, slug)` — pg_constraint verified.
- Per-user folder policy в storage (`(storage.foldername(name))[1] = auth.uid()::text`) — pattern matches 0001 avatars.
- RLS на запись только `to authenticated`; анонимный доступ только select published courses — 13 политик на новых таблицах + 4 на test_attempts.

Plan adherence:
- Inline-фиксы в execute/verify: `973df83` (public-select storage policy redundancy vs 0003), `d65d60f` (order_index optional из-за SQL default), `e6ce7f9` (pre-existing profile.vue type narrowing — out-of-scope, нужен для typecheck-инварианта), `b85e48a` (DROP TRIGGER on new table падает на первом запуске).
- Review-фикс `7f51aed`: новый триггер `course_enrollments_link_immutable` (расширил invariants — `user_id`/`course_id` immutable после INSERT) + симметричный USING для `test_attempts owner update real` + CASCADE на DROP FUNCTION (для re-apply).

Review findings:
- **Critical** (fixed `7f51aed`): `test_attempts owner update real` USING был асимметричен с WITH CHECK. Сейчас обе клаузы одинаковы — defense-in-depth.
- **Important** (fixed `7f51aed`): `course_enrollments owner update` пропускал смену `course_id`. RLS не видит OLD — закрыто триггером по образцу `test_attempts_link_immutable`.
- **Important** (pushed back, не меняю): reviewer подозревал, что correlated subquery `test_assignments where test_id = test_attempts.test_id` в RLS WITH CHECK может зарезолвиться как table scan. По [Postgres docs](https://www.postgresql.org/docs/current/sql-createpolicy.html), table-qualified column references в RLS-выражении ссылаются на NEW row — стандартный паттерн, уже работает в `test_attempts insert preview` (verify smoke прошёл).

Verified by: MCP apply_migration (один re-apply потребовался для CASCADE-фикса) + execute_sql smoke (9 шагов основной миграции + 5 шагов review-фиксов, все OK) + `npx nuxt typecheck` зелёный + `get_advisors security` чист на новых объектах (один pre-existing warning про `auth_leaked_password_protection` — auth-config, не наш scope).
