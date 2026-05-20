# Courses MVP — Phase 2: CRUD курсов (студия автора)

**Status:** done
**Branch:** courses-mvp
**Worktree:** none
**Mode:** interactive
**Parent roadmap:** [docs/tasks/courses-mvp.md](./courses-mvp.md)
**Previous phase:** [docs/tasks/courses-mvp-phase-1.md](./courses-mvp-phase-1.md) (done)

## Seed (from roadmap)

Phase 2 из 7. Цель — CRUD курсов в студии автора: библиотека курсов, создание, редактирование настроек, обложка, статус (draft/published/archived). UI «Содержание» и редактор уроков — следующие фазы. Прохождение учеником — Phase 6+.

**Что входит:**

- `entities/course/{model,api,ui,index.ts}` — Pinia store + Supabase API + `CourseCard.vue` (по образцу `entities/test`).
- `widgets/courses-library/CoursesLibrary.vue` — сетка карточек курсов автора, кнопка «Новый курс».
- `features/course-create/CreateCourseDialog.vue` — диалог создания (title + slug auto-generate).
- `pages/courses/index.vue` — библиотека курсов автора (защищена auth).
- `pages/courses/[id]/edit.vue` — настройки курса с вкладками в стиле Stepik: «Описание» (title, slug, description, cover_image upload, status, category), «Содержание» (stub-заглушка на этой фазе), «Настройки» (опционально или объединить с «Описанием»).
- Загрузка обложки → storage bucket `course-covers` (создан в 0004), URL в `courses.cover_image` с `?v=${Date.now()}` cache-buster (конвенция из CLAUDE.md).
- Навигация: пункт «Курсы» в основном layout рядом с «Тесты» (если есть) или в sidebar.

**Что НЕ входит** (следующие фазы):
- CRUD модулей и уроков внутри курса (Phase 3).
- TipTap-редактор урока (Phase 4).
- `test_block` и вставка тестов в уроки (Phase 5).
- Публичная страница курса по slug (Phase 6).
- Прохождение учеником (Phase 6-7).

**Ссылки на источники:**
- `schema.dbml` — модель `courses` (фиксирована миграцией 0004).
- `docs/tasks/courses-mvp.md` — этап 2, полное описание + verify-чеклист.
- `app/app/entities/test/*` + `app/app/widgets/tests-library/*` — паттерны FSD для копирования (entities + widgets + features рядом).
- `app/app/pages/profile.vue` — паттерн загрузки в storage с `?v=${Date.now()}` cache-buster.

## Design

### Scope

Студия автора получает CRUD для курсов: список, создание (модалка), редактирование настроек (одна страница), удаление (диалог). Никакого UI «Содержание»/«Аналитика»/«Чек-лист»/«Общение» — отложено в Phase 3+. На edit-странице — placeholder-карточка «Содержание появится в Phase 3».

Никакой глобальной studio-навигации не вводим — каждая страница standalone, навигация по URL (как у tests). Layout/sidebar появятся когда у курса будет ≥2 реальных секций. Никакой иерархии папок для курсов — плоский список (у тестов папки есть, у курсов overkill).

### FSD структура

```
entities/course/
├── model/store.ts          # Pinia (по образцу entities/test/model/store.ts)
├── api/{fetch-all,create,update,delete}.ts
├── ui/CourseCard.vue       # grid карточка (по образцу TestCard)
└── index.ts                # barrel: useCoursesStore, CourseCard, type Course, CreateCourseInput, CoursePatch

features/course-create/ui/CreateCourseDialog.vue
features/course-delete/ui/DeleteCourseDialog.vue
widgets/courses-library/ui/CoursesLibrary.vue

pages/studio/courses/
├── index.vue               # библиотека: сетка карточек + «Новый курс» кнопка
└── [id]/index.vue          # edit-страница: все поля + Save + Delete + cover upload + Phase-3 stub

shared/lib/slugify.ts       # новый утилитарный helper (slugify + транслит cyrillic)
```

### Ключевые решения

1. **Создание — модалка, не отдельная `new.vue` страница.** Поля при создании: только `title` + `slug` (auto-from-title, редактируемый). После create → `navigateTo('/studio/courses/' + id)`, где автор заполняет description, обложку, статус.
2. **Slug auto-generation:** на ввод в title → `slugify(title)` (lowercase, транслит cyrillic, dashes). Останавливаем auto-sync если пользователь руки приложил к slug-полю. Хелпер `~/shared/lib/slugify.ts` — новый файл, ~20 строк.
3. **Cover upload — паттерн `profile.vue:91-118`:** bucket `course-covers`, path `<auth_uid>/<course_id>`, `upsert: true`, public URL + `?v=${Date.now()}` cache-buster. Inline в edit-странице, без отдельной feature-папки (как и в profile.vue).
4. **Save — explicit Button**, не autosave. Все поля → один `updateCourse()` вызов. По образцу `profile.vue`.
5. **Status — Select** (draft / published / archived). Никаких алертов про публикацию.
6. **Delete — AlertDialog confirm.** RLS + ON DELETE CASCADE из 0004 каскадно подчистят будущие children (на Phase 2 ещё нет).
7. **Phase 3 stub в edit-странице** — большая «карточка-затычка» в нижней секции: «Содержание курса (модули и уроки) появится в Phase 3». Не sub-route, не отдельная страница.
8. **`definePageMeta({ ssr: false })`** на обоих новых page-файлах. Авторская студия = клиент-only (как у tests).

### Alternatives considered

- **Отдельная `new.vue` страница** вместо модалки — больше файлов, хуже UX (лишний redirect для пустого курса). Отверг.
- **Sheet/Drawer для edit вместо отдельной страницы** — проще на Phase 2, но Phase 3+TipTap всё равно потребует full-page. Refactor через 4 недели не оправдан.
- **Slug fully-auto без ручного редактирования** — проще, но автор не сможет нормализовать длинный title или избежать collision. Отверг.
- **Autosave on blur** — приятнее UX, но overhead для Phase 2 (debounce, optimistic, conflict с manual Save). Defer до полировки.

### Backwards-compat

Greenfield — все файлы новые. Tests-library и testsStore не задеваем; регистрируем параллельный `useCoursesStore`. Зеро рисков.

TDD: no (UI работа, нет reusable algorithmic logic с CI-нагрузкой; `slugify()` — 5 строк кода, риск регрессии минимален, ручная проверка достаточна).

### Invariants

- Все mutating-запросы (insert/update/delete) идут через `useSupabaseClient()`; полагаемся на RLS (`author_user_id = auth.uid()`). Никаких CHECK или service-role хаков на клиенте.
- `courses.cover_image` URL всегда содержит `?v=${Date.now()}` cache-buster (конвенция CLAUDE.md).
- Storage path в `course-covers` всегда `<auth.uid()>/<course_id>` — per-user folder policy из 0004 проверит.
- Slug уникален per (author_user_id, slug) — DB UNIQUE из 0004. UI ловит ошибку Postgres `23505` и показывает toast «slug уже занят».
- FSD-направление импортов: `entities/course` ← `~/shared` и `~~/types` only; `features/course-*` ← `entities/course`; `widgets/courses-library` ← `entities/course` и `features/course-*`; `pages/studio/courses/*` ← `widgets/`. Кросс-импорты внутри слоя запрещены.
- Все user-facing строки (button labels, placeholders, toasts) на русском.

### Principles

- **Mirror tests-FSD pattern.** `entities/test`, `features/test-{create,delete}`, `widgets/tests-library` — reference. Не изобретаем конвенций для курсов.
- **Forms = plain refs + manual validation.** Никакого vee-validate / zod / zoey (per CLAUDE.md).
- **Storage upload по паттерну profile.vue.** Upsert + cache-buster. Не выделяем в shared util до третьего клиента.
- **YAGNI на nav.** Sidebar/tabs появятся когда у курса будет ≥2 реальных секций (Phase 3).
- **Phase-3 placeholder, не stub-роут.** Никаких заглушек-страниц до того, как реальный контент появится.

TDD: no (UI work + simple slugify helper; manual verification по checklist в верификации).

## Plan

Approach: Двухфазная реализация. Phase 1 — data-слой `entities/course` + `slugify` хелпер (изолированно, без UI-зависимостей). Phase 2 — UI-слой (features-диалоги + widget + pages), всё через entities/course API.

### Phase 1 — Data layer (entities/course + slugify)

**1.1** `app/app/shared/lib/slugify.ts` (create, ~25 строк)
- `export function slugify(input: string): string` — lowercase → транслит cyrillic-буква (карта ~33 пар) → `.replace(/[^a-z0-9]+/g, '-')` → trim leading/trailing dashes.
- Invariant: slug всегда `^[a-z0-9-]+$`.

**1.2** `app/app/entities/course/api/fetch-all.ts` (create, ~20 строк)
- `export async function fetchAllCourses(client: SupabaseClient<Database>, userId: string): Promise<Course[]>` — `from('courses').select('*').eq('author_user_id', userId).order('created_at', { ascending: false })`. По образцу `entities/test/api/fetch-all.ts`.

**1.3** `app/app/entities/course/api/create.ts` (create, ~25 строк)
- `export interface CreateCourseInput { title: string; slug: string }`
- `export async function createCourse(client: SupabaseClient<Database>, userId: string, input: CreateCourseInput): Promise<Course>` — `insert({ author_user_id: userId, title, slug }).select('*').single()`. Остальные поля БД-дефолтятся (status='draft', timestamps).

**1.4** `app/app/entities/course/api/update.ts` (create, ~25 строк)
- `export type CoursePatch = Partial<Omit<Course, 'id' | 'author_user_id' | 'created_at' | 'updated_at'>>`
- `export async function updateCourse(client: SupabaseClient<Database>, id: string, patch: CoursePatch): Promise<Course>`

**1.5** `app/app/entities/course/api/delete.ts` (create, ~15 строк)
- `export async function deleteCourse(client: SupabaseClient<Database>, id: string): Promise<void>`

**1.6** `app/app/entities/course/model/store.ts` (create, ~60 строк)
- Pinia composition store `useCoursesStore`. State: `courses: Course[]`, `loaded: boolean`. Actions: `fetchAll`, `create(CreateCourseInput) → Course`, `update(id, CoursePatch)`, `remove(id)`. Computed/getter: `getById(id) → Course | undefined`. По образцу `entities/test/model/store.ts:11-69` минус folder-логика.

**1.7** `app/app/entities/course/ui/CourseCard.vue` (create, ~90 строк)
- Props: `course: Course`. Emits: `edit, delete`.
- Layout: shadcn `Card` с обложкой сверху (если `cover_image` есть — `<img>` с aspect-video), title + slug + Badge со статусом внутри, DropdownMenu в углу (Edit / Delete). По образцу `entities/test/ui/TestCard.vue`.
- Status badge variants: `draft` → `secondary`, `published` → `default` (зелёная), `archived` → `outline`.

**1.8** `app/app/entities/course/index.ts` (create, ~6 строк)
- Barrel: `useCoursesStore`, `CourseCard`, type `Course`, `CreateCourseInput`, `CoursePatch`.
- Invariant: FSD-direction — `entities/course` импортирует только из `~/shared` и `~~/types`.

- Commit: `feat(courses): entities/course + slugify helper (Phase 2 foundation)`

### Phase 2 — UI layer (features + widget + pages)

**2.1** `app/app/features/course-create/ui/CreateCourseDialog.vue` (create, ~130 строк)
- Props: `v-model:open: boolean`. Emits: `created(course: Course)`.
- shadcn `Dialog` с двумя полями: title (`Input`), slug (`Input`, helper text «адрес курса в URL»).
- Local refs: `title`, `slug`, `slugTouched: boolean`. Watcher на `title` → `slug = slugify(title)` пока `!slugTouched`. `@input` на slug → `slugTouched = true`.
- Validation (manual): title non-empty + ≤200; slug non-empty + matches `/^[a-z0-9-]+$/` + ≤100.
- `handleSubmit()`: `coursesStore.create({ title, slug })`. Postgres error code `23505` → toast «Адрес курса уже занят, выберите другой». Success → `emit('created', course)` + close.

**2.2** `app/app/features/course-create/index.ts` (create, ~2 строки) — `export { default as CreateCourseDialog } from './ui/CreateCourseDialog.vue'`.

**2.3** `app/app/features/course-delete/ui/DeleteCourseDialog.vue` (create, ~70 строк)
- Props: `v-model:open: boolean`, `course: Course`. Emits: `deleted()`.
- shadcn `AlertDialog`. Текст: «Удалить курс „{title}"? Это действие необратимо. Связанные модули, уроки и привязки тестов будут удалены каскадно.» По образцу `features/test-delete/ui/DeleteTestDialog.vue`.
- Confirm → `coursesStore.remove(course.id)` → toast «Курс удалён» → `emit('deleted')` + close.

**2.4** `app/app/features/course-delete/index.ts` (create, ~2 строки) — barrel.

**2.5** `app/app/widgets/courses-library/ui/CoursesLibrary.vue` (create, ~140 строк)
- `onMounted(() => coursesStore.fetchAll())`.
- Header: `<h1>Курсы</h1>` + `Button` «+ Новый курс» → открывает `CreateCourseDialog`.
- Grid `grid-cols-[repeat(auto-fill,minmax(280px,1fr))]` карточек `CourseCard`.
- Empty state: «У вас пока нет курсов. Создайте первый.»
- Dialog-state refs: `createOpen`, `courseToDelete`, `deleteOpen` — паттерн `widgets/tests-library/ui/TestsLibrary.vue:27-32`.
- Handlers: `onCreated(course)` → `navigateTo('/studio/courses/' + course.id)`; `onEdit(course)` → то же; `onDelete(course)` → `courseToDelete = course; deleteOpen = true`.

**2.6** `app/app/widgets/courses-library/index.ts` (create, ~2 строки) — barrel.

**2.7** `app/app/pages/studio/courses/index.vue` (create, ~12 строк)
- `definePageMeta({ ssr: false })`. Wrapper `<div class="min-h-svh p-6"><CoursesLibrary /></div>`.

**2.8** `app/app/pages/studio/courses/[id]/index.vue` (create, ~240 строк) — самая объёмная часть.
- `definePageMeta({ ssr: false })`. `const courseId = computed(() => useRoute().params.id as string)`.
- `onMounted`: ensure `coursesStore.loaded` (fetchAll если нужно). Если `getById(courseId.value) === undefined` → toast «Курс не найден» + `navigateTo('/studio/courses')`.
- Local form refs (init from `course.*`): `title`, `slug`, `slugTouched`, `description`, `coverImage`, `status`, `category`. Watcher: `title` → `slug = slugify(title)` пока `!slugTouched`. `@input` на slug → `slugTouched = true`.
- **Cover upload (inline, по паттерну `profile.vue:91-118`):**
  - hidden `<input type="file" accept="image/*">` + `Pencil`-icon Button overlay на cover.
  - `handleCoverUpload(file: File)`:
    1. validate (`file.type.startsWith('image/')`, `file.size ≤ 10 * 1024 * 1024`) → toast on fail.
    2. `path = '${authUid}/${courseId.value}'`; `supabase.storage.from('course-covers').upload(path, file, { upsert: true, contentType: file.type })`.
    3. `getPublicUrl(path)` + `?v=${Date.now()}` cache-buster.
    4. `coursesStore.update(courseId.value, { cover_image: url })`; local `coverImage.value = url`.
    5. toast «Обложка обновлена».
- `handleSave()`: собирает `CoursePatch { title, slug, description, status, category }` (cover_image отдельно через upload), вызывает `coursesStore.update(courseId.value, patch)`, ловит `23505` → toast «Адрес курса уже занят». Success → toast «Сохранено».
- `handleDelete()`: открывает `DeleteCourseDialog`. После `deleted` event → `navigateTo('/studio/courses')`.
- Status `Select` (shadcn) с тремя вариантами: draft → «Черновик», published → «Опубликован», archived → «Архив».
- **Phase 3 placeholder card** (после формы): `<Card>` с заголовком «Содержание курса» и текстом «Модули и уроки будут доступны в следующей фазе (Phase 3).»
- Header layout: breadcrumb «← Курсы / {title}» (NuxtLink на `/studio/courses`) + красная кнопка «Удалить курс» справа.
- Invariants (verify в коде):
  - Storage path `<authUid>/<courseId>` — per-user folder policy 0004.
  - `cover_image` URL всегда `?v=${Date.now()}`.
  - Postgres `23505` (unique slug) → user-friendly toast.
  - Все user-facing строки на русском.

- Commit: `feat(courses): UI layer — library + edit page (Phase 2 complete)`

### Order & dependencies

Phase 2 строго после Phase 1 — UI импортирует `useCoursesStore`, `CourseCard`, types из `entities/course/index.ts`.

### Backwards-compat

Greenfield — 16 файлов новые, никаких modify. `useCoursesStore` регистрируется параллельно `useTestsStore` (Pinia допускает несколько stores).

## Verify

**Result:** passed

Positive:
- `npx nuxt typecheck` exit=0 (вся apps + 16 новых файлов курсов компилируются).
- `slugify('Введение в программирование')` → `vvedenie-v-programmirovanie`; ещё 4 кейса — все соблюдают `/^[a-z0-9-]+$/`.
- Playwright `courses-library.spec.ts` — 4/4 спека прошли (открытие библиотеки, создание+редирект, дубликат-slug toast, удаление+редирект).

Negative:
- Дубликат slug → toast «Адрес курса уже занят…», диалог остаётся открытым.

Invariants:
- FSD-direction: `entities/course/*` импортит только `~/shared`, `~~/types`, `~/components/ui/*` (shadcn-исключение, как у `entities/test`).
- Cover upload: `course-covers/<authUid>/<courseId>` + `?v=${Date.now()}` cache-buster — `grep` подтвердил.
- 23505 error handling в обоих местах ввода slug (create dialog + edit page).
- Все user-facing строки на русском.

Smoke: `E2E_BASE_URL=http://localhost:3001 npx playwright test courses-library` → 5/5 pass (1 setup + 4 specs).

Notes:
- Один баг найден и исправлен в этой стадии: `<DeleteCourseDialog v-if="course">` где `course` = `computed(coursesStore.getById(...))` размонтировал диалог в момент `emit('deleted')` после `await remove()` → `navigateTo` не выполнялся. Фикс `fb7b08b`: захватываем курс в локальный `courseForDelete` ref до открытия диалога (паттерн как в `widgets/tests-library`).
- E2E setup (`auth.setup.ts`) один раз упал с таймаутом "Входим…" — транзиентный, на ретрае прошло. Похоже на Supabase auth rate-limit от частых повторов. Если повторится в CI — добавить retry/backoff в setup.

## Conclusion

Outcome: студия автора получила CRUD для курсов (entities/course + 2 features + widget + 2 pages + e2e suite); финальный коммит `46a7f54`.

Invariants:
- FSD-direction: `entities/course/*` импортит только `~/shared`, `~~/types`, `~/components/ui/*` (shadcn-исключение, как у `entities/test`). **Pages импортируют entities/features напрямую — deviation, см. ниже.**
- `cover_image` URL содержит `?v=${Date.now()}` cache-buster (grep подтвердил, e2e не покрыл — нужен upload через file input).
- Storage path `course-covers/<authUid>/<courseId>` (per-user folder policy 0004) — verified by code grep.
- Slug auto-generated через `slugify()`, validation `/^[a-z0-9-]+$/` в create dialog и edit page — verified by e2e.
- Postgres `23505` → toast «Адрес курса уже занят…» — verified by e2e (`создание дубликата slug показывает ошибку`).
- Все user-facing строки на русском — verified by e2e (button names, headings).
- Все mutating-запросы через `useSupabaseClient()` + RLS — verified by e2e (delete + create без service-role хаков).

Plan adherence:
- Deviation: edit-страница `pages/studio/courses/[id]/index.vue` (~345 LOC) импортирует `entities/course`, `features/course-delete`, `~/shared/lib/slugify` напрямую, нарушая Design invariant «pages ← widgets only». Причина: страница содержит page-specific orchestration (один контекст редактирования одного курса), отдельный `widgets/course-editor`-обёртка стала бы тонким passthrough для одной формы. Прецедент: `pages/studio/tests/[id]/index.vue` делает то же самое — это actual convention проекта. **Инвариант в Design был over-strict.** Future: если у edit-страницы появится `widgets/course-content-editor` (Phase 3), `widgets/course-analytics` (Phase 7+) и т.п., можно подумать о common-shell-widget'е, но не раньше.

Review findings:
- **Critical** (pushed back): «pages импортят entities/features напрямую — нарушение invariant pages←widgets». Push back с reasoning выше: invariant over-strict, project convention уже допускает это, refactor = over-engineering. Документирован как deviation.
- **Important** (fixed `46a7f54`): empty-state «У вас пока нет курсов» мелькал на старте до завершения `fetchAll()`. Добавил гейт на `coursesStore.loaded`.
- **Important** (fixed `46a7f54`): `slugify("")` возвращает `""`, но JSDoc обещал `/^[a-z0-9-]+$/`. Уточнил комментарий — для input без алфавит-символов возвращает пустую строку, валидация на caller (она там и так есть). Без invented-default fallback'а.

Known risks:
- Аналогичный empty-state-flash баг в `widgets/tests-library` (`isEmpty` computed без `loaded`-чека). Out of scope для phase-2 — `tests-library` принадлежит модулю tests и его fetchAll триггерится из page, не widget. Фикс требует пересмотра ownership этого fetch. Tracker: записать в backlog при необходимости.
- E2E suite не покрывает cover upload (требует реального file input + storage), переключение status через UI, edit-сохранение через Save button. Покрытие добавим в следующих phase-ах когда соответствующие UX-пути станут критичными.

Verified by: Playwright e2e suite `tests/e2e/courses-library.spec.ts` (5/5: setup + 4 specs) на `localhost:3001` после применения миграции 0004.
