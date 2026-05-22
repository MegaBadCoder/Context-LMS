# Courses MVP — Phase 6a: Preview курса для автора

**Status:** done
**Branch:** courses-mvp
**Worktree:** none
**Mode:** interactive
**Parent roadmap:** [docs/tasks/courses-mvp.md](./courses-mvp.md)
**Previous phases:** Phase 1 (schema) → 2 (CRUD курсов) → 3 (модули + уроки + DnD) → 4 (TipTap-редактор) → 5 (inline test_block), все done.
**Split decision:** этап 6 раздроблен на 6a (preview для автора) и 6b (прохождение учеником + enrollment) — Phase 6b остаётся в roadmap, но дизайнится отдельно.

## Seed (from user request)

> «надо сделать preview курса, чтобы учитель как ученик мог зайти и посмотреть как все выглядит в новом виде»

**Цель:** автор открывает свой курс в режиме «как ученик увидит» — для UX-проверки контента (Phase 4 уроков, Phase 5 test_block'ов) до того как ученики появятся. Никакого enrollment'а, никакого `lesson_progress`, никаких real `test_attempts` (с FK).

**Что входит:**

- `widgets/lesson-viewer/LessonViewer.vue` — read-only рендер `lessons.content_json` через TipTap `Editor` с `editable: false`. Использует те же extensions, что и редактор (StarterKit, Image), но **другой NodeView для `test_block`** — вместо редакторской карточки рендерит preview-карточку теста.
- Preview-NodeView для `test_block` — карточка с title теста + кнопкой «Начать тест» (поведение определяется в design).
- `pages/studio/courses/[id]/preview.vue` (или похожая) — layout: sidebar с программой курса (модули + уроки, current highlighted), main — `<LessonViewer>` урока. Sidebar навигация переключает урок.
- Кнопка «Preview» из `pages/studio/courses/[id]/index.vue` (редактирование курса) или из lesson-edit-page → открывает preview-страницу.

**Что НЕ входит** (Phase 6b / 7):
- `course_enrollments` — нет. Автор не записывается.
- `lesson_progress` — нет. Не отслеживаем сдан / не сдан.
- Real `test_attempts` (с `assignment_id` + `enrollment_id`) — нет, RLS их и не пустит без enrollment'а. Если делаем интерактивный тест inline — используем preview-mode attempts (оба FK NULL), как уже работает `/studio/tests/[id]/preview`.
- Публичная страница курса по slug — Phase 6b.
- `/learn` pages (моё обучение) — Phase 6b.
- Inline gate behavior (скрытие блоков ниже `test_block.gate=true`) — Phase 7.
- Course publish / unpublish workflow — отложен.

**Ссылки на источники:**
- `app/app/widgets/test-taking/ui/TestTaking.vue` — existing inline-test UX, работает на preview-mode `test_attempts` (NULL FKs). Reusable.
- `app/app/features/test-preview-start/ui/PreviewButton.vue` — паттерн запуска preview-attempt'а (создаёт attempt → navigate to `/studio/tests/[id]/preview/[attemptId]`).
- `app/app/pages/studio/tests/[id]/preview/*` — full preview-flow для отдельного теста.
- `app/app/widgets/lesson-editor/model/test-block-node.ts` — TipTap Node, можно extend()/configure() для override NodeView в viewer'е.
- `app/app/widgets/lesson-editor/model/use-lesson-editor.ts` — паттерн создания Editor.
- `app/app/entities/course-section`, `app/app/entities/lesson` — модули и уроки уже доступны через stores.

## Design

### Purpose
Дать автору режим «view as student» для своего курса до того, как ученики появятся. Author кликает «Preview» из course-edit / lesson-edit → попадает на Stepik-like страницу с sidebar (программа курса) и main (read-only рендер урока). Test-блоки рендерятся interactive: кнопка «Начать тест» → разворачивает inline `TestTaking` widget на preview-mode `test_attempts` (NULL FKs) → submit → результат + retry. Никаких `course_enrollments`, никаких real attempts, никакого `lesson_progress`.

### Chosen approach

**Route shape.** Nuxt page `app/pages/studio/courses/[id]/preview/[lessonId].vue`. `id` — course-id, `lessonId` — currently-shown lesson. При `course-edit` кнопке «Preview» без lessonId — page-component resolve'ит первый урок первого модуля курса (через sectionsStore + lessonsStore) и `navigateTo(..., { replace: true })` на канонический URL. URL стабильный, shareable между автором и (потенциально) preview-сессией внутри студии.

**Page layout.** Двухколоночный grid: `grid-cols-[280px_1fr]` (mobile-stack via `md:grid-cols-[280px_1fr]`).
- **Sidebar (left, 280px).** Sticky header: title курса + кнопка «← Назад в редактор» (`navigateTo('/studio/courses/[id]')`). Ниже — collapsible модули (по умолчанию все expanded). Внутри модуля — список уроков (icon + title); current lesson — `bg-accent`. Клик по уроку → `navigateTo('/studio/courses/[id]/preview/[newLessonId]')`. Никаких progress-индикаторов (нет lesson_progress в 6a). Никакой completion-чекмарки. Просто плоская навигация по программе.
- **Main.** Header урока (title уровня h1, без edit-controls). Ниже — `<LessonViewer :lesson="lesson" />` widget.

**LessonViewer widget.** `widgets/lesson-viewer/ui/LessonViewer.vue` создаёт TipTap `Editor` с `editable: false`, `content: lesson.content_json`. Extensions: same StarterKit + Image что в editor, **плюс** новый `TestBlockViewer` extension (см. ниже) вместо editor TestBlock. Рендерит через `<EditorContent>`. Re-mounts при смене `lesson.id` (key prop). Tailwind типографика — share через export'нутый CSS-класс `tiptap-content` или duplicate (см. design unknowns).

**TestBlock node — refactor для двух NodeView.** Сейчас базовый node-spec + NodeView совмещены в `app/widgets/lesson-editor/model/test-block-node.ts`. По FSD, widget'ы не могут импортировать друг друга, и нам нужен общий node-spec для editor и viewer. Refactor:
- **`app/entities/test-assignment/model/test-block-node-base.ts`** — экспорт `BaseTestBlock = Node.create({ name: 'test_block', group: 'block', atom: true, draggable: true, addAttributes(): { assignment_id, gate }, parseHTML, renderHTML })` — без NodeView. Это «shape» node'а: имя, атрибуты, сериализация. Этот же spec используют и editor и viewer Editor instances → один тип node'а, одинаковые `content_json`, одинаковая сериализация.
- **`app/widgets/lesson-editor/model/test-block-node.ts`** (existing, refactor) — `BaseTestBlock.extend({ addNodeView() { return VueNodeViewRenderer(EditorTestBlockNodeView) } })`. Editor-only NodeView (`TestBlockNodeView.vue` — карточка с gate Switch, Settings popover, Delete) остаётся как есть.
- **`app/widgets/lesson-viewer/model/test-block-node.ts`** (new) — `BaseTestBlock.extend({ addNodeView() { return VueNodeViewRenderer(ViewerTestBlockNodeView) } })`.
- **`ViewerTestBlockNodeView.vue`** (new, в `widgets/lesson-viewer/ui/`) — карточка теста в двух состояниях: `idle` (title теста, passing_score, кнопка «Начать тест»), `taking` (inline `<TestTaking :payload="..." />`). Никакого gate Switch, никакого Settings, никакого Delete. Кнопка «Начать тест» вызывает `startPreviewAttempt(test_id)` (existing `app/entities/test-attempt/api/start.ts` — оба FK NULL по умолчанию), затем `fetchForTaking(attemptId)` → передаёт payload в `<TestTaking>` inline. После submit (через existing `useSubmitPreview`) ViewerTestBlockNodeView переключается в state `result` (score%, passed bool, кнопка «Пройти ещё раз» — которая снова стартует attempt). `max_attempts` намеренно игнорируется в preview-режиме (автор всегда может ретраить — это write-flow validation для real attempts из 6b).

**Reuse existing test-taking.** Не пишем новый widget для inline-прохождения — `widgets/test-taking/ui/TestTaking.vue` уже работает на preview-mode attempts. ViewerTestBlockNodeView оборачивает его в карточку и lifecycle-state (`idle | taking | result`). Все existing `app/entities/test-attempt/api/start.ts`, `fetch-for-taking.ts`, `fetch-for-results.ts`, `submit.ts` используются без изменений — они уже подразумевают preview-mode (NULL FKs) и не зависят от `course_enrollments`. Это критично: 6a не меняет test-attempt API, только consumer'ы.

**FSD-direction для 6a:**
- `entities/test-assignment` ← `~/shared`, `~~/types` (new file `model/test-block-node-base.ts`).
- `widgets/lesson-editor` ← `~/entities/test-assignment` (импорт `BaseTestBlock`).
- `widgets/lesson-viewer` ← `~/entities/test-assignment` (импорт `BaseTestBlock`) + `~/widgets/test-taking` (импорт `TestTaking`) + `~/entities/test-attempt` (импорт start/fetch/submit) + `~/entities/test` (для title теста).
  - **Note:** widget→widget импорт (`lesson-viewer ← test-taking`) — точечно нарушает FSD-direction (peers). Альтернатива: extract `TestTaking` в feature/entity. Не делаем в 6a (refactor heavy, TestTaking ещё стабилизируется). Документируем как accepted technical debt — fix в отдельной задаче, если widget→widget станет паттерном.
- `pages/studio/courses/[id]/preview/[lessonId].vue` ← `~/widgets/lesson-viewer` + `~/entities/course` + `~/entities/course-section` + `~/entities/lesson`.

**Entry points.**
- `app/pages/studio/courses/[id]/index.vue` (course-edit) — кнопка `<Button variant="outline" as="a" :href="..." target="_blank">Preview</Button>` рядом с уже существующими CTA. Href: `/studio/courses/[id]/preview` (без lessonId — page resolve'ит первый урок).
- `app/pages/studio/courses/[id]/lessons/[lessonId]/edit.vue` (lesson-edit) — такая же кнопка, но `/studio/courses/[id]/preview/[lessonId]` (этот же урок).
- Open в новой вкладке (`target="_blank"`) — чтобы автор не терял черновик в редакторе.

**Empty-state cases.**
- Курс без модулей / уроков → preview page показывает «У курса пока нет уроков» + ссылку на course-edit.
- Урок с пустым `content_json` → TipTap рендерит пустой ProseMirror (placeholder из существующего Placeholder extension мы НЕ ставим в viewer — пустой урок просто пустой).
- `test_block` ссылается на удалённый/orphan `test_assignment` (Phase 5 leave-orphans) → ViewerTestBlockNodeView показывает «Тест недоступен» + disabled state. Не падает.
- `test_block` ссылается на assignment чей `tests` не loaded в `testsStore` → preload в page onMounted (`testsStore.fetchAll()`), как в lesson-edit (commit b3b1b08).

### Tradeoffs that settled it
- **Inline vs new-tab preview**: новая вкладка (`target="_blank"`) выигрывает — автор не теряет несохранённый черновик в editor, preview можно держать рядом.
- **Один NodeView с branching vs два extension'а**: два extension'а — TipTap-каноничный паттерн, чище separation, единственный cost — рефактор существующего node'а в `entities/test-assignment` (один файл move).
- **Reuse `TestTaking` vs новый inline widget**: reuse — TestTaking уже работает, протестирован в студии тестов. Cost: widget→widget import (accepted debt).
- **Preview-mode attempt vs no-attempt scoring**: используем preview-mode `test_attempts` (NULL FKs) — это уже supported по RLS, реиспользует submit/fetch-for-results pipeline, не требует нового client-side scoring engine. Cost: каждый retry создаёт запись в БД (orphaned attempts на автора), но это уже происходит из студии тестов — не новый риск.

### Unknowns / risks
- **Tailwind типографика для viewer.** В editor стили живут в `.tiptap-content :deep(...)` scoped CSS в `LessonEditor.vue`. В viewer те же стили нужны (h1/h2/p/code/pre/ul/blockquote/img). Опции: (a) duplicate CSS в `LessonViewer.vue` (быстро, drift risk), (b) extract в `assets/css/tiptap-content.css` и `@import` в оба widget'а (правильно, тривиально). Решение: **(b)** — extract в shared CSS. Это маленький refactor существующего scoped style.
- **TestTaking widget пишет в БД при `useSubmitPreview`.** Создаёт записи в `test_attempt_answers` для preview-attempt'а. Этот state живёт между retry-попытками? `start.ts` создаёт новый attempt → новый `attempt_id` → старые ответы привязаны к старому attempt'у. Retry создаёт fresh attempt. Это работает по факту, надо verify в Playwright.
- **Тест без вопросов** (test с 0 active questions) → TestTaking показывает «Нет вопросов». Author preview этого должен видеть. Не fix'им, не red flag, просто observable.

### Backwards-compat risks
- **Move `test-block-node.ts` из `widgets/lesson-editor` в `entities/test-assignment`.** `content_json` в БД содержит `{ type: 'test_block', attrs: { assignment_id, gate } }` — этот формат не меняется (node name и attrs идентичны). Существующие уроки продолжают работать. E2e specs `lesson-test-block.spec.ts` импортируют от `~/widgets/lesson-editor` — поправим импорты, поведение не меняется.
- **`extend()` в lesson-editor.** `BaseTestBlock.extend({ addNodeView })` сохраняет тот же `name: 'test_block'` → TipTap не различает «новый node» — это тот же node, просто с другим runtime NodeView. Backwards-compat сохранён.
- **Phase 6b reuse.** Если 6b будет рендерить тот же урок ученику с **real** test_attempts (с FK), ViewerTestBlockNodeView'у потребуется проп `mode: 'preview' | 'real'` и `enrollment_id?`. Не делаем сейчас — но интерфейс компонента (`<ViewerTestBlockNodeView>`) пишем так, что добавить prop'ы в 6b будет тривиально (default mode='preview').

TDD: no (reason: преимущественно UI и navigation; logic — composition уже существующего test-attempt API. Coverage через Playwright e2e в Verify.)

### Invariants
- `lessons.content_json` имеет идентичную сериализацию в editor и viewer — `BaseTestBlock` shared, `parseHTML`/`renderHTML` совпадают. Никаких viewer-only attrs.
- В preview никогда не создаются real test_attempts (`assignment_id` или `enrollment_id` ≠ NULL). Только preview-mode attempts (оба NULL).
- В preview никогда не создаются записи `course_enrollments` или `lesson_progress`.
- `max_attempts` теста игнорируется в preview (не блокирует retry).
- Preview-страница доступна только автору курса. RLS на `courses`, `course_sections`, `lessons` уже это обеспечивает (select `auth.uid() = author_user_id` policy от 0004) — никакой extra-логики на client'е.
- LessonViewer Editor monо `editable: false` — никакой случайной мутации `content_json`.

### Principles
- Reuse over rewrite — не пишем второй TestTaking; не пишем второй scoring engine; не пишем второй test-attempt API.
- Preview ≠ student — никаких progress-индикаторов, никаких gate'ов, никаких enrollment'ов. Visually похоже, semantically изолировано.
- One node, two views — TestBlock — это data shape (name + attrs + serialization), NodeView — это rendering. Отдельные NodeView per Editor instance — канон TipTap.
- FSD-direction строго соблюдается на entity-layer (`entities/test-assignment` shared base). Допускаем точечный widget→widget импорт (`lesson-viewer ← test-taking`) как accepted debt с трекинг-комментом.

## Plan

Approach: refactor `TestBlock` в shared base (entities/test-assignment) → editor extend сохраняется без поведенческих изменений → новый `widgets/lesson-viewer` (Editor `editable:false` + ViewerTestBlockNodeView с idle/taking/result state) → page-routes под `/studio/courses/[id]/preview[/[lessonId]]` → preview-кнопки на course-edit/lesson-edit → Playwright e2e.

### Phase 1 — Refactor: BaseTestBlock + shared typography CSS

- **1.1** `app/app/entities/test-assignment/model/test-block-node-base.ts` (create)
  - Export `BaseTestBlock = Node.create({ name, group, atom, draggable, addAttributes, parseHTML, renderHTML })` — копия текущего spec'а из `widgets/lesson-editor/model/test-block-node.ts` минус `addNodeView`.
  - No NodeView. Used by both editor and viewer via `.extend({ addNodeView: ... })`.
  - Invariant **I1** (identical serialization editor/viewer).
- **1.2** `app/app/entities/test-assignment/index.ts` (modify)
  - Re-export `BaseTestBlock` from new file.
- **1.3** `app/app/widgets/lesson-editor/model/test-block-node.ts` (modify, full rewrite)
  - Replace `Node.create(...)` with `BaseTestBlock.extend({ addNodeView() { return VueNodeViewRenderer(TestBlockNodeView) } })`. Export name unchanged (`TestBlock`).
  - Invariant **I1**.
- **1.4** `app/assets/css/tiptap-content.css` (create)
  - Extract `.tiptap-content :deep(...)` typography block from `LessonEditor.vue` (lines ~54–93). Same selectors, same `@apply` utilities.
  - Include `@reference "./tailwind.css";` directive — required for Tailwind v4 `@apply` outside scoped Vue (existing CLAUDE.md convention).
- **1.5** `app/app/widgets/lesson-editor/ui/LessonEditor.vue` (modify)
  - Replace scoped `<style scoped>` block with `<style scoped>@import '~/assets/css/tiptap-content.css';</style>` (or remove scoped and import in `<script setup>` — see Tailwind v4 import semantics; snippet to verify in execute). Behavior identical.
- Commit: `refactor(courses): extract BaseTestBlock + shared tiptap typography`

Snippet (1.1, key shape):
```ts
export const BaseTestBlock = Node.create({
  name: 'test_block',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() { return { assignment_id: { default: '' }, gate: { default: false } } },
  parseHTML() { return [{ tag: 'div[data-type="test-block"]' }] },
  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'test-block' })]
  },
})
```

### Phase 2 — LessonViewer widget + ViewerTestBlockNodeView

- **2.1** `app/app/widgets/lesson-viewer/model/test-block-node.ts` (create)
  - Export `ViewerTestBlock = BaseTestBlock.extend({ addNodeView() { return VueNodeViewRenderer(ViewerTestBlockNodeView) } })`.
  - Invariant **I1**.
- **2.2** `app/app/widgets/lesson-viewer/ui/ViewerTestBlockNodeView.vue` (create)
  - Props: standard `NodeViewProps`.
  - State: `state = ref<'idle' | 'taking' | 'result'>('idle')`, `attemptPayload = ref<TakingPayload | null>(null)`, `resultScore = ref<{ percent: number; passed: boolean } | null>(null)`.
  - Computed: `assignment` (from `useTestAssignmentsStore().assignmentById(node.attrs.assignment_id)`), `test` (from `useTestsStore().tests.find(...)`).
  - `state === 'idle'`: card с `test.title`, `assignment.passing_score`%, кнопка «Начать тест». Disabled+«Тест недоступен» если `!assignment || !test` (orphan).
  - `state === 'taking'`: `<TestTaking :payload="attemptPayload!" />` + watch на attempt'е через `useSubmitPreview` resolve → переключение в `result` (см. 2.3).
  - `state === 'result'`: score% + «Сдано»/«Не сдано» (passed = `percent >= passing_score`), кнопка «Пройти ещё раз» (→ снова `startAttempt`, state → 'taking').
  - `startAttempt()`: `await startTestAttempt({ test_id, assignment_id: null, enrollment_id: null })` (existing API из `entities/test-attempt`) → `await fetchForTaking(attemptId)` → `attemptPayload.value = payload; state.value = 'taking'`.
  - Invariants **I2** (NULL FKs), **I3** (no enrollment/lesson_progress side effects), **I4** (no max_attempts check).
- **2.3** `app/app/entities/test-attempt/api/submit.ts` — verify signature (modify if needed)
  - Current `useSubmitPreview` уже навигирует на result-страницу. Нужен альтернативный path: return `{ score_percent, passed }` без navigation. Option A — добавить `onSubmitted?: (result) => void` callback; option B — extract в lower-level `submitAttempt(attemptId)` API (без `useRouter`), и оставить `useSubmitPreview` как UI-wrapper над ним.
  - Solution: **option B** — extract pure submit API `app/entities/test-attempt/api/submit.ts` exporting `submitAttempt(attemptId): Promise<{ score_percent, passed }>`. Existing `useSubmitPreview` composable из `features/test-preview-submit` (если есть) переключается на него. ViewerTestBlockNodeView вызывает `submitAttempt` напрямую.
  - Need to verify: existing `submit.ts` уже expose'ит plain function? Check during execute, document accordingly. If yes — no API change, only consumer wiring.
- **2.4** `app/app/widgets/lesson-viewer/ui/LessonViewer.vue` (create)
  - Props: `lesson: Lesson`.
  - Создаёт `Editor` через `new Editor({ content: lesson.content_json, editable: false, extensions: [StarterKit, Image, ViewerTestBlock] })`. Без Placeholder, без Slash, без TestBlock(editor).
  - `<EditorContent>` обёрнут в `<div class="tiptap-content">` (shared CSS из Phase 1).
  - Watch на `() => lesson.id` → destroy+create editor (или используем `:key="lesson.id"` на root div и `onBeforeUnmount` cleanup в composable).
  - Invariant **I6** (editable: false).
- **2.5** `app/app/widgets/lesson-viewer/index.ts` (create)
  - Barrel export: `LessonViewer`, `ViewerTestBlock`.
- Commit: `feat(courses): lesson-viewer widget + ViewerTestBlockNodeView (Phase 6a core)`

### Phase 3 — Preview page routes

- **3.1** `app/app/pages/studio/courses/[id]/preview/index.vue` (create)
  - On mount: fetch course → sections → first section → first lesson → `navigateTo(\`/studio/courses/${id}/preview/${firstLessonId}\`, { replace: true })`.
  - Empty state: «В курсе нет уроков» + ссылка `← Назад в редактор` (`/studio/courses/[id]`).
- **3.2** `app/app/pages/studio/courses/[id]/preview/[lessonId].vue` (create)
  - On mount: parallel `Promise.all([courseStore.fetchOne(id), sectionsStore.fetchByCourse(id), lessonsStore.fetchByCourse(id), testAssignmentsStore.fetchByLesson(lessonId), testsStore.fetchAll()])` — preload всё что нужно для viewer'а и sidebar'а.
  - Layout: `<div class="grid grid-cols-1 md:grid-cols-[280px_1fr]">`.
  - Sidebar component inline (или extract в `widgets/course-program-sidebar` — defer, простой markup ниже):
    - Header: title курса + «← Назад в редактор» link.
    - For each section (ordered by `order_index`): collapsible block, expanded по умолчанию. Внутри — list lessons (ordered by `order_index`). Current lesson — `bg-accent`. Click → `NuxtLink to="/studio/courses/[id]/preview/[lesson.id]"`.
  - Main: `<header><h1>{{ lesson.title }}</h1></header>` + `<LessonViewer :lesson="lesson" />`.
  - SSR: `definePageMeta({ ssr: false })` — author-only, не SEO-критично, проще логику пуллинга держать клиентской.
  - Invariant **I5** (RLS обеспечивает доступ — никаких client-side author checks).
- Commit: `feat(courses): preview page routes (Phase 6a)`

### Phase 4 — Entry-point buttons

- **4.1** `app/app/pages/studio/courses/[id]/index.vue` (modify)
  - Добавить `<Button variant="outline" as="a" :href="\`/studio/courses/${course.id}/preview\`" target="_blank" rel="noopener">Preview</Button>` рядом с кнопкой «Создать урок» в header курса (или в edit-form actions row — место уточнит execute, посмотрев текущий layout).
- **4.2** `app/app/pages/studio/courses/[id]/lessons/[lessonId]/edit.vue` (modify)
  - Аналогичная кнопка, ссылается на `/studio/courses/${courseId}/preview/${lessonId}`.
- Commit: `feat(courses): preview entry-point buttons`

### Phase 5 — Playwright e2e

- **5.1** `app/tests/e2e/courses-preview.spec.ts` (create)
  - Setup: создать course → section → lesson с content_json содержащим параграф + test_block (через editor или прямо в БД via supabase client в `beforeAll`).
  - Specs:
    - **renders preview from course-edit**: open course-edit → click «Preview» → URL `/studio/courses/.../preview/<firstLessonId>` (или redirect-цепочка) → sidebar показывает программу → main показывает урок и карточку теста.
    - **navigates between lessons via sidebar**: create 2nd lesson → click её в sidebar → URL обновляется → main меняется.
    - **starts test inline**: в preview-page кликнуть «Начать тест» → TestTaking рендерится inline → presence `Вопрос 1 из N`.
    - **submits + sees result**: ответить, submit → ViewerTestBlockNodeView показывает score% и кнопку «Пройти ещё раз». **Не** должен navigate'нуть на `/studio/tests/.../preview/.../results`.
    - **retry creates fresh attempt**: клик «Пройти ещё раз» → state → 'taking' → новый `Вопрос 1 из N` (либо первый question id отличается от прошлого, либо просто presence заново).
  - Cleanup: snapshot/cleanup orphan test_attempts (не критично — БД test-only).
- Commit: `test(courses): preview e2e (Phase 6a)`

### Test strategy

E2e через Playwright (`courses-preview.spec.ts`). Coverage по 5 поведениям выше. Unit-tests не нужны: BaseTestBlock — declarative spec; ViewerTestBlockNodeView — UI lifecycle поверх существующего API; pages — orchestration. Логики, которая стоила бы юнит-теста, в 6a нет.

### Order & dependencies

Sequential. Phase 1 (refactor) — non-blocking для остальных Phase'ов 2-4, но обязан быть first commit (иначе viewer не сможет импортировать BaseTestBlock). Phase 5 (e2e) запускаем после 4 — нужны pages и buttons.

### Open questions / risks / rollback

- **Risk**: existing `app/tests/e2e/lesson-test-block.spec.ts` импортирует TestBlock node? — Нет, e2e работают через UI (data-type селекторы). Refactor Phase 1 безопасен. **Verify в Phase 1**: запустить `lesson-test-block.spec.ts` после refactor — должен остаться зелёным.
- **Risk**: Tailwind `@reference` в standalone `.css` файле может не подхватиться Vite-плагином — нужно проверить в Phase 1. Fallback: оставить CSS дублированной в обоих widget'ах (drift cost mild).
- **Risk**: `submitAttempt` extraction (2.3) может сломать `features/test-preview-submit` если такой composable существует и активно используется. **Verify**: grep `useSubmitPreview` перед изменением. Если consumers > 1 — extract pure function под, leave composable as-is.
- **Rollback**: каждый phase = свой commit. `git revert` любой phase возвращает в working state. Phase 1 revert — самый рискованный (виджеты ссылаются на новый файл) → если revert'им 1, надо revert'нуть 2 тоже.
- **Backwards-compat (restated)**: `test_block` node name + attrs неизменны → existing `content_json` parse'ится без миграции. Editor TestBlock NodeView не меняется (только источник `Node.create` → `BaseTestBlock.extend`) → e2e Phase 5 specs остаются зелёными.

## Verify

**Result:** passed

Positive:
- Preview-кнопка из course-edit → opens `/studio/courses/[id]/preview/[firstLessonId]` (после resolve в `preview/index.vue`)
- Sidebar навигация между уроками меняет URL и main-контент
- «Начать тест» → InlineTestTaking рендерит `Вопрос 1 из N`
- Submit теста показывает score% inline без navigation, кнопка «Пройти ещё раз» видна
- Retry возвращает state → 'taking', `Вопрос 1 из N` снова виден

Negative:
- Existing editor TestBlock e2e (`lesson-test-block.spec.ts`) — 5/5 pass после Phase 1 refactor (no regression)
- Full Playwright suite — 28 passed / 2 skipped (pre-existing DnD fixme), 0 failed

Invariants:
- **I1** BaseTestBlock shared spec — `entities/test-assignment/model/test-block-node-base.ts` единственный source, editor + viewer extend()
- **I2** NULL FKs — `entities/test-attempt/api/start.ts:25-26` хардкодит `assignment_id: null, enrollment_id: null`; viewer node view вызывает `startPreview` напрямую
- **I3** no enrollment/lesson_progress writes — grep по `app/widgets/lesson-viewer/` + `pages/.../preview/` показывает только tracking-комментарий, никаких SQL-вызовов
- **I4** max_attempts ignored — нет соответствующих проверок в ViewerTestBlockNodeView; retry button безусловно стартует новый attempt
- **I6** Editor `editable: false` — `widgets/lesson-viewer/ui/LessonViewer.vue:20`

Smoke: `npm run dev` → http://localhost:3000 отвечает, `/` → 302 `/sign-in` (auth middleware), `/sign-in` → 200. Authenticated browser-flow покрыт e2e specs (Playwright real chromium).

Commits: 74c724c, 7e68a86, ea39e81, 726e046, 20e8bfe.

## Conclusion

Outcome: Stepik-like preview-режим автора с inline-прохождением тестов, sidebar навигацией и shared TipTap NodeView через BaseTestBlock. Финальный коммит `3cd2986`.

Invariants:
- **I1** identical content_json — `entities/test-assignment/model/test-block-node-base.ts` единственный источник spec'а, editor и viewer extend()-ятся над ним. parseHTML/renderHTML наследуются.
- **I2** preview-mode FKs — `entities/test-attempt/api/start.ts:25-26` хардкодит `assignment_id: null, enrollment_id: null`; ViewerTestBlockNodeView вызывает `startPreview(testId)` напрямую без передачи FKs.
- **I3** no enrollment/lesson_progress writes — grep по `widgets/lesson-viewer/` + `pages/.../preview/` показывает только tracking-комментарий, никаких insert/update.
- **I4** max_attempts ignored — retry безусловно вызывает `startAttempt()` без проверки `assignment.max_attempts`.
- **I5** author-only access — page polагается на RLS политики 0001/0004 (`auth.uid() = author_user_id` на courses/sections/lessons); empty-state на fetch-error.
- **I6** editable false — `widgets/lesson-viewer/ui/LessonViewer.vue:20`.

Review findings:
- **Critical** (fixed `3cd2986`): `ViewerTestBlockNodeView.onSubmit` читал `questionsStore.byTest[testId]` который никогда не fill'ился в preview flow → submitAttempt получал пустой snapshot и scoreAttempt возвращал 0% для любого ответа; параллельно QuestionMatching ломался (options pool пустой). Pattern из `pages/studio/tests/[id]/preview/[attemptId]/index.vue:28` не был воспроизведён в lesson-viewer. Фикс: `await questionsStore.fetchForTest(test.id)` в `startAttempt()` после `fetchAttemptForTaking`. E2e не поймал — Spec 4 ассертил presence «X%» строки, не корректность значения.
- **Important** (fixed `3cd2986`): `tiptap-content.css` shared `min-h-[40vh]` на `.ProseMirror` — editor-only affordance (click target), в viewer создавал 40vh пустоты для коротких уроков. Перенесено обратно в LessonEditor scoped style.

Deviations from plan:
- Plan 2.2 предполагал реиспользовать `TestTaking` widget напрямую; вместо этого создан `widgets/lesson-viewer/ui/InlineTestTaking.vue` (+~100 LoC) — `TestTaking.submit` вшит на navigation через `useSubmitPreview`, что нарушает inline-режим. Альтернатива (расширить TestTaking опциональным `onSubmitted` callback) была сложнее cleanup'а; решение поднимать в Phase 6b/refactor.

Future work:
- E2e: Spec 4 проверяет presence результата, не корректность %. Score-based assertion (с known-correct answers in setup) поймал бы зануление snapshot'а. Justification: e2e обогащение — отдельная задача.
- widget→widget peer import (`lesson-viewer ← test-taking`) — accepted debt с tracking comment в `InlineTestTaking.vue:2`. Justification: Phase 6a Design, refactor candidate когда widget→widget станет паттерном.
- `min-h-[40vh]` остаётся в LessonEditor — viewer теперь let-it-grow по контенту. Если короткие уроки выглядят неуютно в viewer'е — добавить scoped `min-h-screen`/`min-h-[60vh]` в preview page main-col, не в shared CSS.

Verified by: Playwright `courses-preview.spec.ts` 5/5 + `lesson-test-block.spec.ts` 4/4 (no regression after Phase 1 refactor), full suite 28/2 fixme, `npm run build` clean, `npx nuxt typecheck` clean.
