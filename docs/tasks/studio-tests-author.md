# Studio Tests — Author Creation & Preview

**Status:** done
**Branch:** main
**Worktree:** none
**Mode:** interactive

## Context

Реализация авторской части модуля тестов LMS-платформы «Контекст» по FSD-архитектуре.

**Источники:**
- `schema.dbml` (корень репо) — целевая схема БД для модуля тестов.
- `claude_code_brief_tests.md` (корень репо) — техническое задание. В scope этой задачи: разделы **4** (сценарии автора) и **4.6** (preview автором). Студенческое прохождение (раздел 5) — отдельный релиз.

**FSD scope:** добавляем FSD-слои для модуля тестов. Допускается лёгкий рефакторинг существующих компонентов (auth/profile) в FSD-структуру там, где это даёт явную пользу для тестов (общие слои `entities/user`, `shared/ui`).

**Что точно НЕ входит:**
- Студенческое прохождение тестов (раздел 5 брифа).
- Привязка тестов к курсам через `test_assignments` (нужна, но как backend-зависимость; UI авторской привязки — другой релиз).
- Любые курсы/уроки/подписки в UI.

## Design

### Цель и scope

Ввести в Nuxt 4-приложение FSD-архитектуру и поверх неё реализовать авторскую часть модуля тестов: библиотека (папки + список тестов), создание/редактирование теста и вопросов трёх типов (`single_choice`, `multiple_choice`, `matching`), preview-прохождение теста автором. Соответствует разделам 4 и 4.6 брифа.

Что НЕ входит:
- Студенческое прохождение (раздел 5 брифа).
- Привязка тестов к курсам через `test_assignments`, UI назначений.
- Любые курсы/уроки/подписки/платежи в UI.
- Активация авторства (отдельный gate `/studio/**` — отложен).
- WYSIWYG-редактор для текста.
- Атомарная RPC-функция сохранения вопроса (отложена — для MVP допускаем последовательные insert/delete с клиента).

### Архитектура

**FSD-слои размещаются рядом с Nuxt-каталогом `pages/`** внутри `app/app/`. Слой FSD-`pages` не вводится — Nuxt-`pages/` сохраняет роль файлового роутинга; файлы в нём — тонкие обёртки, импортирующие виджеты и устанавливающие page meta.

```
app/app/
├─ shared/      lib (test-scoring, folder-tree, sortable), api (supabase helpers), ui (расширение shadcn)
├─ entities/    test, test-folder, test-question, test-attempt
│               ├─ model/   — Pinia store + типы
│               ├─ api/     — supabase-запросы (CRUD, fetch)
│               └─ ui/      — атомарные view-компоненты (карточка теста, строка вопроса)
├─ features/    test-folder-{create,rename,delete,move}; test-{create,rename,delete,move-to-folder};
│               test-question-{add,edit,toggle-active,delete,reorder}; test-preview-{start,submit}
├─ widgets/     folders-tree, tests-library, test-editor, question-editor (модалка),
│               test-taking, test-results
└─ pages/       Nuxt-роутинг (см. ниже)
```

**Направление зависимостей строгое:** `shared ← entities ← features ← widgets ← (Nuxt pages)`. Внутри одного слоя кросс-импорты избегаем; если нужно — поднимаемся на слой выше.

Существующий код (`sign-in.vue`, `sign-up.vue`, `profile.vue`, `confirm.vue`, `index.vue`) **не трогаем** в этом релизе. Перенос в FSD — только если общий shared/ui-компонент окажется реально нужен в обоих местах. Декомпозиция нынешних страниц — отдельная задача.

### Nuxt-маршруты

- `/studio/tests` — `widgets/folders-tree` + `widgets/tests-library`. Quoque-параметр `?folder={id}` для deep-link на папку.
- `/studio/tests/new` — форма создания теста (название, описание, папка, shuffle_questions).
- `/studio/tests/[id]` — `widgets/test-editor` (заголовок теста + чекбокс shuffle + список вопросов + модалка `widgets/question-editor`).
- `/studio/tests/[id]/preview/[attemptId]` — `widgets/test-taking` с пометкой «Preview».
- `/studio/tests/[id]/preview/[attemptId]/results` — `widgets/test-results` для preview-результатов.

Без middleware `/studio/**`-gate'а (отложен — любой авторизованный пользователь может зайти в студию; RLS защищает от чужих данных).

### Backend: миграция `0002_tests.sql`

Создать новой миграцией. Не меняет ничего из `0001_profiles.sql`.

**Enums:** `question_type` (`single_choice` | `multiple_choice` | `matching`), `test_show_answers_mode` (`never` | `after_pass` | `after_each_attempt`).

**Таблицы:**
- `test_folders` (со self-ref `parent_folder_id`),
- `tests` (с `folder_id` nullable, `shuffle_questions`),
- `test_questions` (с `is_active`),
- `test_answer_options`,
- `test_match_pairs`,
- `test_attempts` (с nullable `assignment_id` и `enrollment_id` **без FK constraint** — таблиц-родителей в этом релизе нет; FK добавим в миграции 0003 когда появятся `test_assignments` / `course_enrollments`),
- `test_attempt_answers`.

**`is_active` для вопросов** — добавляется в этой миграции (в dbml-схеме его явно нет, но бриф 4.4/8 опирается на него). Документируем как расхождение схемы с dbml.

**Триггеры:**
- `updated_at` на `tests`, `test_folders` (reuse `set_updated_at()` из 0001).
- `tests_folder_owner_check` BEFORE INSERT/UPDATE — `folder_id IS NULL` либо `test_folders.author_user_id = tests.author_user_id`. Защита от кросс-авторской укладки.

Триггеры валидации ответов (один `is_correct` для single, `0 < |C| < k` для multiple, уникальные `match_text` для matching) **не делаем** — валидируем на клиенте при сохранении вопроса.

**RLS:**
- `test_folders`, `tests`, `test_questions`, `test_answer_options`, `test_match_pairs`: `FOR ALL` авторам своих + `SELECT` авторам своих. Не-авторы не видят и не пишут.
- `test_attempts` (preview-only в этом релизе): `INSERT` только при `assignment_id IS NULL AND enrollment_id IS NULL AND test_id ∈ свои тесты`. `SELECT` свои попытки + автор видит попытки по своим тестам.
- `test_attempt_answers`: SELECT через owner-attempt, INSERT/UPDATE — пока `attempts.finished_at IS NULL`.

### TypeScript-типы

Добавить в `types/database.types.ts` (ручная поддержка — по конвенции CLAUDE.md):
- enum-типы `QuestionType`, `TestShowAnswersMode`,
- интерфейсы `TestFolder`, `Test`, `TestQuestion`, `TestAnswerOption`, `TestMatchPair`, `TestAttempt`, `TestAttemptAnswer`,
- расширить `Database['public']['Tables']` и `Database['public']['Enums']`.

### Алгоритм оценивания (`shared/lib/test-scoring.ts`)

Чистая функция, без зависимостей на supabase/Vue. Контракт по брифу 3.1:

```ts
type QuestionLike = { type: QuestionType; correctElements: number; totalOptions?: number }
function scoreQuestion(q: QuestionLike, response: ResponseData): { pointsEarned: number; isFullyCorrect: boolean }
function scoreAttempt(answers: ScoredAnswer[]): { score: number; maxScore: number; percentage: number }
```

Скрытые (`is_active = false`) вопросы не передаются в `scoreAttempt`. `is_passed` для preview — `null`.

### UX-решения

- **Редактор вопроса — модалка** поверх редактора теста (shadcn Dialog). Без deep-link.
- **Drag-and-drop**: `sortablejs` через `@vueuse/integrations/useSortable`. Применяется для: перетаскивания тестов между папками, папок в папки, изменения `order_index` вопросов.
- **Защита от циклов папок** — на клиенте перед DnD-операцией (через `shared/lib/folder-tree.ts`, `isDescendant(target, candidate)`).
- **Промежуточные ответы preview** — в Pinia-сторе `useAttemptDraftStore` (по ключу `attemptId`), переживают переходы между вопросами. На submit — пакет вставок в `test_attempt_answers` + апдейт `test_attempts`. Draft в БД не пишем.
- **shadcn-vue компоненты** — добавлять по факту нужды в стадии execute. Текущий набор (avatar, button, card, input, label, sonner) дополняется через `npx shadcn-vue@latest add <name>`.

### Tradeoffs, на которых остановились

| Решение | За | Против |
|---|---|---|
| FK assignment_id/enrollment_id без constraint | миграция работает в одиночку | в БД временно можно вписать любой UUID — но `INSERT`-RLS требует NULL для preview, так что в этой задаче риска нет |
| Без author-gate | быстрее MVP, RLS защищает данные | non-author попадает в `/studio` и видит пустой список — мелкий UX-шум, приемлем |
| Модалка вместо подстраницы для вопроса | меньше навигации, проще | нет URL-shareable на конкретный вопрос |
| Без атомарной RPC | меньше БД-кода | при разрыве сети остаётся «полусохранённый» вопрос; пользователь увидит ошибку и перешлёт |
| Без триггеров валидации вопросов | проще миграция | дублирует валидацию на клиенте; на чужом клиенте можно создать невалидный вопрос (но RLS закрывает чужих авторов от наших таблиц, так что урон только своему профилю) |
| Без активации авторства | scope short | пользователь не может «легально» получить slug; для тестирования диплома slug правится в Supabase Dashboard |

### Backwards-compat

Greenfield по части тестов. Существующих consumers нет. Файлы `pages/sign-in.vue`, `pages/sign-up.vue`, `pages/profile.vue`, `pages/confirm.vue`, `pages/index.vue` не модифицируются. `app/nuxt.config.ts` не меняется (паттерн `components` уже подходит — FSD-каталоги внутри `app/app/` не пересекаются с auto-import паттерном для shadcn). `database.types.ts` расширяется аддитивно.

### Открытые/неподтверждённые точки (на стадию плана)

- Где живут typed-обёртки над supabase-client (например `entities/test/api/list.ts` vs `shared/api/...`). Конвенцию закрепить в плане первым же файлом.
- Pinia вводится в проект (`@pinia/nuxt`). Сторы живут по FSD-конвенции в `entities/*/model/` — по одному на сущность (`useTestsStore`, `useFoldersStore`, `useQuestionsStore`, `useAttemptDraftStore`). Composables в `features/*/api/` оборачивают сторы для конкретных операций.
- Точный сигнатурный контракт `scoreQuestion` для трёх типов — финализируется в плане.

TDD: yes — только для `shared/lib/test-scoring.ts` и `shared/lib/folder-tree.ts` (чистые алгоритмы; регрессии формулы оценивания критичны для корректности). Для UI / Supabase-вызовов — нет (стандартные интеграции, регрессии быстро видны через `up:try`).

### Invariants

- Новые Nuxt-страницы в `app/app/pages/studio/**` — тонкие обёртки. Бизнес-логика и обращения к Supabase для модуля тестов живут в `entities/*/api/` или `features/*/api/`. Эти SFC страниц не импортируют `useSupabaseClient` напрямую. (Существующие страницы — `sign-in`, `sign-up`, `profile`, `confirm`, `index` — этот инвариант не покрывает; они будут унифицированы отдельной задачей.)
- Направление зависимостей FSD соблюдается: `shared` не импортирует ничего сверху, `entities` — только `shared`, и т. д. Тестируется по факту через статический контроль (eslint-rule в перспективе; в этом релизе — code review).
- Скрытые вопросы (`test_questions.is_active = false`) не попадают ни в попытку (preview не загружает их), ни в `max_score`, ни в `score`. Прошлые `test_attempt_answers` от уже закрытых попыток сохраняются.
- `test_answer_options.is_correct` не покидает сервер при отображении вопроса в активной попытке. Загружается отдельным запросом только после `finished_at` для страницы результатов.
- В этом релизе все `test_attempts` имеют `assignment_id IS NULL AND enrollment_id IS NULL`. Любая попытка вставить ненулевые значения отклоняется RLS (политика `INSERT` пропускает только preview-форму).
- Триггер `tests_folder_owner_check` гарантирует, что `tests.folder_id` всегда указывает на папку того же автора. Клиент может полагаться на это и не повторять проверку.
- Миграция 0002 не модифицирует таблицы из 0001.

### Principles

- FSD-направление зависимостей: `shared ← entities ← features ← widgets ← pages`. Если нужна точка кросс-связи между сущностями — поднимаемся в `widgets`. Кросс-импорты внутри слоя избегаем.
- Один файл features/entities = одна понятная пользовательская операция или одно понятие предметной области. Не лепим «utils»-помойку.
- shadcn-vue components добавляем по факту нужды каждой фичи — `npx shadcn-vue@latest add <name>`, без массовой пред-установки.
- UI-копия и валидационные сообщения — на русском, как в существующем коде.
- Тостами (vue-sonner) сообщаем пользователю. `console.error` — только для разработки.
- `widgets/test-taking` и `widgets/test-results` проектируем так, чтобы их можно было монтировать в будущей `/learn`-стороне без рефакторинга — то есть они не знают, preview это или course-attempt; различает их вызывающая страница и подаваемые props/composables.
- Никаких WYSIWYG, никаких editor.js/BlockNote в этом релизе. Описание теста и текст вопроса — обычный `<Textarea>`.

## Plan

Approach: 6 фаз по одному коммиту. Сначала ставим инфраструктуру (deps + миграция + типы + чистые алгоритмы под TDD), затем строим снизу вверх по FSD-слоям, по странице за фазу — каждая фаза заканчивается работающим UI-куском.

FSD-импорты — **только явные**. Auto-import Nuxt не настраиваем для FSD-каталогов (внутри `entities/*`, `features/*`, `widgets/*` пишем `import { ... } from '~/entities/test'` и т.п. через `index.ts`-баррели). Существующий `components: [{ path: '~/components', ignore: ['**/ui/**'] }]` не трогаем — каталог пуст, мешать не будет.

### Phase 1 — Setup: pinia, sortablejs, vitest

- **1.1** `app/package.json` (modify, dependencies+devDependencies)
  - Добавить deps: `pinia`, `@pinia/nuxt`, `sortablejs`, `@vueuse/core`, `@vueuse/integrations`
  - Добавить devDeps: `vitest`, `@types/sortablejs`
  - Добавить script `"test": "vitest run"` и `"test:watch": "vitest"`
- **1.2** `app/nuxt.config.ts:8` (modify, `modules`)
  - Добавить `'@pinia/nuxt'` в `modules`
- **1.3** `app/vitest.config.ts` (create)
  - `defineConfig({ test: { include: ['app/**/*.test.ts'], environment: 'node' } })` + alias `~` → `./app`
- Commit: `chore: setup pinia, sortablejs, vitest`

### Phase 2 — DB migration 0002 + types

- **2.1** `app/supabase/migrations/0002_tests.sql` (create)
  - Drop test-таблиц в обратном порядке (как в 0001) для повторного запуска
  - Enums: `question_type`, `test_show_answers_mode`
  - Таблицы: `test_folders`, `tests` (со столбцом `shuffle_questions`), `test_questions` (с **новым** столбцом `is_active boolean not null default true` — задокументировать в комментарии «расхождение со схемой dbml, требуется бриф 4.4/8»), `test_answer_options`, `test_match_pairs`, `test_attempts` (`assignment_id uuid` и `enrollment_id uuid` БЕЗ FK constraint), `test_attempt_answers`
  - Все индексы из dbml-схемы
  - Триггер `set_updated_at()` (переиспользуем из 0001) на `tests`, `test_folders`
  - Триггер `tests_folder_owner_check()` BEFORE INSERT/UPDATE на `tests`: `folder_id IS NULL OR EXISTS (SELECT 1 FROM test_folders WHERE id = NEW.folder_id AND author_user_id = NEW.author_user_id)`
  - RLS-политики (см. Design → Backend → RLS). Конкретно для `test_attempts`: одна `INSERT` политика `assignment_id IS NULL AND enrollment_id IS NULL AND user_id = auth.uid() AND test_id IN (SELECT id FROM tests WHERE author_user_id = auth.uid())`
  - Invariants: 4, 5, 6, 7 из Design (скрытые вопросы, preview-only, владелец папки, изоляция миграций)
- **2.2** `app/types/database.types.ts` (modify, добавления в конец)
  - Типы: `QuestionType`, `TestShowAnswersMode`, `TestFolder`, `Test`, `TestQuestion`, `TestAnswerOption`, `TestMatchPair`, `TestAttempt`, `TestAttemptAnswer`, `ResponseData` (см. контракт в Phase 3.1)
  - Дополнить `Database['public']['Tables']` и `Database['public']['Enums']`
- Commit: `feat(db): tests module schema, RLS, types`

### Phase 3 — shared/lib: scoring + folder-tree (TDD)

TDD-anchor. Тесты пишем первыми, затем реализацию.

- **3.1** `app/app/shared/lib/test-scoring.ts` (create)
  ```ts
  export type ScoringQuestion =
    | { id: string; type: 'single_choice'; options: { id: string; isCorrect: boolean }[] }
    | { id: string; type: 'multiple_choice'; options: { id: string; isCorrect: boolean }[] }
    | { id: string; type: 'matching'; pairs: { id: string; correctMatch: string }[] }

  export type ScoringResponse =
    | { kind: 'single_choice'; selectedOptionId: string | null }
    | { kind: 'multiple_choice'; selectedOptionIds: string[] }
    | { kind: 'matching'; selections: Record<string, string> }

  export function scoreQuestion(q: ScoringQuestion, r: ScoringResponse): { pointsEarned: number; maxPoints: number; isFullyCorrect: boolean }
  export function scoreAttempt(scored: { pointsEarned: number; maxPoints: number }[], passingScore: number | null): { score: number; maxScore: number; percentage: number; isPassed: boolean | null }
  ```
- **3.2** `app/app/shared/lib/test-scoring.test.ts` (create) — см. Test strategy ниже
- **3.3** `app/app/shared/lib/folder-tree.ts` (create)
  ```ts
  export type FlatFolder = { id: string; parent_folder_id: string | null; name: string; order_index: number }
  export type FolderNode = FlatFolder & { children: FolderNode[]; testsCountSubtree: number }
  export function buildTree(folders: FlatFolder[], testsByFolder: Record<string, number>): FolderNode[]
  export function isDescendant(candidateAncestorId: string, nodeId: string, folders: FlatFolder[]): boolean
  ```
- **3.4** `app/app/shared/lib/folder-tree.test.ts` (create) — см. Test strategy
- **3.5** `app/app/shared/lib/sortable.ts` (create) — тонкая типизированная обёртка над `useSortable` из `@vueuse/integrations/useSortable`
- Commit: `feat(shared/lib): scoring + folder-tree algorithms (TDD)`

### Phase 4 — Studio Tests List page (`/studio/tests`, `/studio/tests/new`)

Добавляем shadcn-vue: `dialog`, `alert-dialog`, `dropdown-menu`, `textarea`, `separator`, `skeleton`.

- **4.1** `app/app/entities/test-folder/` (create)
  - `model/types.ts` — re-export `TestFolder` из `~~/types`
  - `model/store.ts` — `useFoldersStore` (Pinia). Поля: `folders: TestFolder[]`, `testsCountByFolder: Record<string, number>`, computed `tree: FolderNode[]` (через `buildTree`). Методы: `fetchAll()`, `create(name, parentFolderId)`, `rename(id, name)`, `move(id, parentFolderId)`, `remove(id, mode: 'move-children-up' | 'reject-if-non-empty')`
  - `api/` — отдельные функции CRUD над `test_folders` через `useSupabaseClient()`
  - `ui/FolderRow.vue` — карточка папки (иконка, имя, счётчик, кнопки действий)
  - `index.ts` — public API: `useFoldersStore`, `FolderRow`, типы
- **4.2** `app/app/entities/test/` (create) — аналогично: `model/store.ts` (`useTestsStore`, поля `tests: Test[]`, computed `byFolder`), `api/{fetchAll,create,rename,update,moveToFolder,remove}.ts`, `ui/TestCard.vue`, `index.ts`
- **4.3** `app/app/features/test-folder-create/ui/CreateFolderDialog.vue` (create) — shadcn Dialog с одним полем `name` + дропдауном `parentFolderId`; вызывает `useFoldersStore().create`
- **4.4** `app/app/features/test-folder-rename/ui/RenameFolderDialog.vue` (create) — аналогичная модалка
- **4.5** `app/app/features/test-folder-delete/ui/DeleteFolderDialog.vue` (create) — AlertDialog с выбором mode при непустой папке
- **4.6** `app/app/features/test-folder-move/model/use-folder-dnd.ts` (create) — composable, использует `shared/lib/sortable` + `isDescendant` для блокировки циклов; вызывает `useFoldersStore().move`
- **4.7** `app/app/features/test-create/ui/CreateTestForm.vue` (create) — форма для страницы `/new`: `title`, `description`, `folderId` (выбор), `shuffleQuestions`; вызов `useTestsStore().create` → `navigateTo('/studio/tests/' + id)`
- **4.8** `app/app/features/test-move-to-folder/model/use-test-dnd.ts` (create)
- **4.9** `app/app/features/test-delete/ui/DeleteTestDialog.vue` (create) — AlertDialog
- **4.10** `app/app/widgets/folders-tree/ui/FoldersTree.vue` (create) — рекурсивный рендер `FolderNode`, root «Все тесты», эмит `update:selectedFolderId`; DnD через `use-folder-dnd` + `use-test-dnd`
- **4.11** `app/app/widgets/tests-library/ui/TestsLibrary.vue` (create) — две секции: «Подпапки» (рекурсивно из текущего узла дерева) + «Тесты» (из `useTestsStore.byFolder[currentFolderId]`)
- **4.12** `app/app/pages/studio/tests/index.vue` (create) — `<NuxtLayout>`-обёртка, грид `[FoldersTree | TestsLibrary]`, читает `?folder=...`, дёргает `fetchAll` обоих сторов в `onMounted`. `definePageMeta({ ssr: false })` (приватная страница, SSR не нужен).
- **4.13** `app/app/pages/studio/tests/new.vue` (create) — обёртка над `CreateTestForm`. Дефолтное `folderId` берём из `?folder=...`.
- Invariants: 1 (тонкие страницы), 2 (направление FSD), 6 (folder owner — БД триггер защищает)
- Commit: `feat(studio): tests library with folders tree and DnD`

### Phase 5 — Test Editor (`/studio/tests/[id]`)

Добавляем shadcn-vue: `checkbox`, `radio-group`, `badge`, `tooltip`.

- **5.1** `app/app/entities/test-question/` (create)
  - `model/types.ts` — `QuestionWithChildren = TestQuestion & ({ type:'single_choice'|'multiple_choice'; options: TestAnswerOption[] } | { type:'matching'; pairs: TestMatchPair[] })`
  - `model/store.ts` — `useQuestionsStore`. Поля: `byTest: Record<string, QuestionWithChildren[]>`. Методы: `fetchForTest(testId)`, `add(testId, type)`, `save(question: QuestionWithChildren)` (вставляет/обновляет вопрос + полностью переписывает options или pairs тремя последовательными запросами: delete-old, insert-new, update-question), `toggleActive(qid, isActive)`, `remove(qid)`, `reorder(testId, orderedIds)`
  - `api/` — функции под каждый метод. `fetchForTest` делает один запрос с `select('*, test_answer_options(*), test_match_pairs(*)')`
  - `ui/QuestionRow.vue` — компактная строка с номером, обрезанным текстом, бейджем типа, счётчиком, кнопками действий (drag handle, toggle active, edit, delete)
- **5.2** `app/app/features/test-rename/ui/InlineTestTitle.vue` (create) — клик → input → blur сохраняет через `useTestsStore.rename`
- **5.3** `app/app/features/test-question-add/model/use-add-question.ts` (create) — composable: вставка дефолтного вопроса заданного типа (single: 2 опции по умолчанию, multiple: 3 опции, matching: 2 пары) → возврат id для открытия модалки
- **5.4** `app/app/features/test-question-edit/` (create)
  - `model/validate.ts` — валидаторы по типам (single: ровно 1 is_correct, multi: 0 < |C| < k, matching: уникальные `match_text`); возвращают `{ ok: true } | { ok: false; message: string }`
  - `ui/QuestionEditorSingleChoice.vue`, `ui/QuestionEditorMultipleChoice.vue`, `ui/QuestionEditorMatching.vue` — формы по типам (см. бриф 4.5.1–4.5.3)
- **5.5** `app/app/features/test-question-toggle-active/ui/ToggleActiveButton.vue` (create) — кнопка с tooltip; вызывает store
- **5.6** `app/app/features/test-question-delete/ui/DeleteQuestionDialog.vue` (create) — AlertDialog
- **5.7** `app/app/features/test-question-reorder/model/use-questions-dnd.ts` (create) — drag handle в `QuestionRow`, on-drop вызывает `useQuestionsStore.reorder`
- **5.8** `app/app/widgets/test-editor/ui/TestEditor.vue` (create) — хедер с `InlineTestTitle` + Textarea для описания + Checkbox shuffle (через `useTestsStore.update` с debounce); список `QuestionRow` с DnD; кнопка «+ Добавить вопрос» с DropdownMenu выбора типа; mount-state `editingQuestionId: ref<string|null>`
- **5.9** `app/app/widgets/question-editor/ui/QuestionEditorDialog.vue` (create) — shadcn Dialog. Выбирает форму по `question.type`. Кнопки «Сохранить», «Отмена», «Удалить». Перед save вызывает соответствующий `validate`.
- **5.10** `app/app/pages/studio/tests/[id]/index.vue` (create) — fetch теста и вопросов в `onMounted`, рендер `TestEditor` + `QuestionEditorDialog` (биндинг `v-model:editingQuestionId`). Кнопка «Preview» вызывает `features/test-preview-start` (готовится в Phase 6 — добавим пустой компонент-заглушку или импорт сделаем в P6; см. open questions).
- Invariants: 1, 2, 5 (`is_correct` уходит клиенту — но это редактор, автор имеет право, инвариант касается attempt-страниц, не редактора)
- Commit: `feat(studio): test editor with question CRUD`

### Phase 6 — Preview attempt (`/studio/tests/[id]/preview/[attemptId]` + results)

- **6.1** `app/app/entities/test-attempt/` (create)
  - `model/types.ts` — `AttemptWithMeta`, `ResponseData` re-export из `shared/lib/test-scoring`
  - `model/draft-store.ts` — `useAttemptDraftStore`. Поля: `byAttempt: Record<string, Record<string, ResponseData>>`. Методы: `set(attemptId, questionId, response)`, `get(attemptId, questionId)`, `getAll(attemptId)`, `clear(attemptId)`
  - `api/start.ts` — `startPreview(testId): Promise<{ attemptId: string }>`. Считает следующий `attempt_number` SELECT-ом, insert в `test_attempts`. Без `assignment_id`/`enrollment_id`.
  - `api/submit.ts` — `submitAttempt(attemptId, allResponses, questionsSnapshot): Promise<void>`. Использует `scoreQuestion` для каждого активного вопроса, агрегирует через `scoreAttempt(.., null)` (preview → `isPassed = null`), пакетно вставляет `test_attempt_answers`, апдейтит `test_attempts.{finished_at, score, max_score, percentage, is_passed}`.
  - `api/fetch-for-taking.ts` — `fetchAttemptForTaking(attemptId)`: возвращает `{ attempt, questions: TestQuestion[], options: TestAnswerOption[] (БЕЗ is_correct), pairs: TestMatchPair[] (только prompt_text + id) }`. Реализация: либо отдельная view с CHECK auth.uid, либо явный select без `is_correct` (и без `match_text` для не-завершённых попыток). Берём явный select без `is_correct` — Invariant 4.
  - `api/fetch-for-results.ts` — `fetchAttemptForResults(attemptId)`: возвращает всё включая `is_correct` и правильные `match_text`. RLS уже разрешает чтение через `test_attempts_author_view` + owner.
- **6.2** `app/app/features/test-preview-start/ui/PreviewButton.vue` (create) — кнопка, вызывает `startPreview(testId)` → `navigateTo('/studio/tests/' + testId + '/preview/' + attemptId)`. Используется в `widgets/test-editor` и в `entities/test/ui/TestCard.vue` (как доп. слот, либо отдельная инжекция в `TestsLibrary`)
- **6.3** `app/app/features/test-preview-submit/model/use-submit.ts` (create) — composable, вытаскивает черновик из `useAttemptDraftStore.getAll`, грузит `questionsSnapshot` (с `is_correct` — авторская привилегия), вызывает `submitAttempt`, редиректит на `.../results`
- **6.4** `app/app/widgets/test-taking/ui/TestTaking.vue` (create) — header «Preview», список вопросов (с учётом `shuffle_questions` локально), сайд-навигация, кнопка «Завершить». Передаёт `attemptId` всем дочерним.
- **6.5** `app/app/widgets/test-taking/ui/QuestionSingleChoice.vue`, `.../QuestionMultipleChoice.vue`, `.../QuestionMatching.vue` (create) — обновляют `useAttemptDraftStore.set`. Для matching `match_text` перемешиваются локально.
- **6.6** `app/app/widgets/test-results/ui/TestResults.vue` (create) — шапка с итогом (для preview бейдж «Preview, без зачёта»), список вопросов с правильными ответами, цветовая раскраска по `is_fully_correct` / `points_earned`. Кнопка «Пройти заново» создаёт новый attempt.
- **6.7** `app/app/pages/studio/tests/[id]/preview/[attemptId]/index.vue` (create) — `fetchAttemptForTaking` → рендер `TestTaking`. Защита: если `finished_at !== null` → редирект на `/results`.
- **6.8** `app/app/pages/studio/tests/[id]/preview/[attemptId]/results.vue` (create) — `fetchAttemptForResults` → `TestResults`. Защита: если `finished_at === null` → редирект назад на прохождение.
- Invariants: 1, 2, 3 (`is_active = false` не грузится в `fetchAttemptForTaking`), 4 (нет `is_correct` в taking-API), 5 (NULL assignment + enrollment), 6 (folder owner — не релевантно)
- Commit: `feat(studio): test preview attempt and results`

### Test strategy

TDD только Phase 3. UI и Supabase — `up:try`.

`test-scoring.test.ts`:
- single_choice: правильный → 1; пустой → 0; неправильный → 0
- multiple_choice: точное совпадение → |C|; пустой → 0; все опции (spam) → 0; частично без ошибок → c; частично с одной ошибкой → корректная дробь `c − w·|C|/(k−|C|)`, не уходит ниже 0
- matching: все правильно → |C|; половина → |C|/2; пустой → 0
- `scoreAttempt`: `percentage` округляется до 2 знаков; `isPassed = null` при `passingScore = null`; `isPassed = true/false` при заданном проценте; `max_score = 0` (нет активных вопросов) → `percentage = 0`, `isPassed = null`

`folder-tree.test.ts`:
- `buildTree`: плоский → корректное дерево; счётчик `testsCountSubtree` суммирует поддерево; orphan-папки (parent_id указывает на несуществующую) идут в корень
- `isDescendant`: прямой потомок → true; внук → true; сам себе → false; не-потомок → false; цикл в данных не зацикливает функцию (хард-лимит глубины)

### Order & dependencies

Строго последовательно: 1 → 2 → 3 → 4 → 5 → 6. Phase 5 опирается на `useTestsStore` из Phase 4; Phase 6 — на `useQuestionsStore` из Phase 5 (для `questionsSnapshot` в submit).

### Open questions / risks / rollback

- **Поведение кнопки «Preview» в редакторе теста.** Создаётся в Phase 6 (`PreviewButton`). В Phase 5 на странице редактора либо рендерим заглушку «Preview скоро», либо ждём до Phase 6 (рекомендация — заглушка-disabled кнопка, чтобы каждая фаза заканчивалась рабочей страницей).
- **Re-run миграции 0002 после изменения схемы (dev).** Включаем `drop ... cascade` в начало миграции (по образцу 0001). Это удалит preview-attempts при каждом перенакате — для dev приемлемо.
- **Применение миграции 0002.** Только вручную через Supabase Dashboard SQL Editor. Указано в commit-сообщении Phase 2.
- **DnD дерева папок при глубокой вложенности.** SortableJS без nested-плагина не обрабатывает древовидное D'n'D из коробки — реализуем как «drop folder onto folder» (re-parent), без manual ordering внутри одного parent'а. Папки внутри parent'а сортируются по `(order_index, name)`. Изменение `order_index` — не в этом релизе.
- **Полусохранённый вопрос при разрыве сети.** `useQuestionsStore.save` делает 3 последовательных запроса (delete-options → insert-options → update-question). Если падает на середине — пользователь увидит toast, состояние БД останется согласованным благодаря удалению options перед вставкой новых. Атомарной RPC не делаем.

### Backwards-compat

Greenfield по модулю тестов. Существующие auth/profile-страницы и миграция 0001 не модифицируются ни в одной фазе.

## Verify

**Result:** passed

Positive:
- `npm test` → 38/38 (test-scoring + folder-tree)
- `npx nuxt typecheck` → только pre-existing `app/pages/profile.vue:110` (TS2345, не введён этим тасом)
- dev-сервер + curl на `/studio/tests`, `/studio/tests/new`, `/studio/tests/[id]`, `.../preview/[attemptId]`, `.../results` → все 302 (auth-middleware), ошибок компиляции нет
- 17 shadcn-vue компонентов в `app/app/components/ui/`

Invariants:
- (1) `grep useSupabaseClient app/app/pages/studio/` → пусто (после fix-коммита `c73e8eb`)
- (2) `grep '~/features\|~/widgets\|~/pages' app/app/entities/` → пусто (после fix-коммита `c73e8eb`)
- (3) `is_active` фильтрация: `fetch-for-taking.ts:54 .eq('is_active', true)` + `use-submit.ts .filter(q => q.is_active)`
- (4) `fetch-for-taking.ts` select без `is_correct`/`match_text`
- (5) `start.ts` insert: `assignment_id: null, enrollment_id: null`
- (6) `0002_tests.sql:170,186` функция и триггер `tests_folder_owner_check`
- (7) 0002 не модифицирует таблицы 0001 — ссылки на `public.users(id)` только через FK

Notes:
- Первый прогон verify (на коммите `22675d0`) выявил два нарушения FSD-инвариантов (pages импортировали `useSupabaseClient`, `entities/test-question/ui/QuestionRow.vue` импортировал из `features/`). Fix-коммит `c73e8eb`: api-функции `entities/test-attempt/api/*` сами берут client через `#imports`; `QuestionRow` отдаёт actions через named slot, `widgets/test-editor` монтирует `ToggleActiveButton` внутри слота.
- Миграция `0002_tests.sql` вручную в Supabase Dashboard не применялась — пользователь применяет сам. Полный e2e (UI ↔ БД) в этом цикле не проверен; после применения стоит прогнать `up:try` на golden path (создать папку → создать тест → добавить 3 вопроса разных типов → preview → submit → results).

## Conclusion

Outcome: модуль авторской части тестов (библиотека, редактор, preview) реализован за 6 phase-коммитов `5f55549..22675d0` плюс два fix-коммита `c73e8eb` (FSD-инварианты в preview-flow) и `c4107d0` (review-findings).

Invariants:
- (1) Pages-тонкость — `grep useSupabaseClient app/app/pages/studio/` пусто после `c73e8eb`
- (2) FSD-направление — `grep '~/features\|~/widgets\|~/pages' app/app/entities/` пусто после `c73e8eb`
- (3) `is_active=false` не в подсчёте — фильтр в `fetch-for-taking.ts` и `use-submit.ts`
- (4) `is_correct`/`match_text` не уходит при taking — explicit select в `fetch-for-taking.ts:53`
- (5) preview-only — INSERT-RLS + UPDATE-RLS (после `c4107d0`) запрещают ненулевые `assignment_id`/`enrollment_id`
- (6) folder owner — триггер `tests_folder_owner_check` в `0002_tests.sql:186`
- (7) 0002 не модифицирует 0001 — ссылки на `public.users(id)` только в FK

Review findings:
- Critical (matching candidates пусты из-за `payload.value = p` до `fetchForTest`) — резолвлено в `c4107d0`, swap порядка awaits.
- Important (`test_attempts owner update` не запрещал ненулевые assignment/enrollment в WITH CHECK) — резолвлено в `c4107d0`.
- Important (`save.ts` делал update перед delete/insert, что теряло question_text при сбое insert) — резолвлено в `c4107d0`, переставлено на delete → insert → update.

Verified by: TDD-юниты (38/38), nuxt typecheck (только pre-existing `profile.vue:110`), `npm run dev` + curl на 5 новых маршрутов (302 auth-redirect). **E2E с реальной БД не пройден** — миграция `0002_tests.sql` применяется пользователем вручную в Supabase Dashboard; после применения нужен `up:try` на golden path (создать папку → тест → 3 вопроса разных типов → preview → submit → results).

### Deviations from plan

- Phase 1: `@pinia/nuxt` поставили `^0.11.3` вместо умолчания `^0.10.x` — 0.10.x объявляет peerDep `nuxt ^3.15.0` и при install получает `module disabled due to incompatibility` под Nuxt 4. 0.11.x совместим с Nuxt 4. Commit `5f55549`.
- Phase 4: доп. shadcn-vue `select` и `radio-group` (не были в списке плана) — нужны для дропдауна выбора родительской папки и radio-выбора режима удаления непустой папки. Commit `a1419d5`.
- Phase 4: внутренний хелпер `widgets/folders-tree/ui/FolderTreeLevel.vue` для рекурсивного рендера — не публичный, не в barrel. Vue-идиоматичный способ self-recursion без template-self-reference.
- Phase 4: api-функции принимают `SupabaseClient<Database>` (из `@supabase/supabase-js`), а не `ReturnType<typeof useSupabaseClient>` — auto-import `useSupabaseClient` недоступен в plain `.ts`. Stores кастуют client через `Parameters<typeof apiFn>[0]`. Пейзаж переносится в Phase 5/6.
- Phase 6: `fetchAttemptForTaking` и `fetchAttemptForResults` принимают доп. параметр `currentUserId` — явная проверка `attempt.user_id === currentUserId` для defense-in-depth поверх RLS. Без silent fallback. Commit `22675d0`.
