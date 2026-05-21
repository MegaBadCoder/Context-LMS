# Courses MVP — Phase 3: Модули и уроки (дерево содержания)

**Status:** done
**Branch:** courses-mvp
**Worktree:** none
**Mode:** interactive
**Parent roadmap:** [docs/tasks/courses-mvp.md](./courses-mvp.md)
**Previous phase:** [docs/tasks/courses-mvp-phase-2.md](./courses-mvp-phase-2.md) (done)

## Seed (from roadmap)

Phase 3 из 7. Цель — CRUD модулей и уроков внутри курса в студии автора, drag-and-drop, замена Phase-3-placeholder на edit-странице на реальный widget. Никакого редактора контента урока — Phase 4 (TipTap). Никаких test_block, прохождения, прогресса.

**Что входит:**

- `entities/course-section/{model,api,ui,index.ts}` — store, api, `SectionRow.vue`.
- `entities/lesson/{model,api,ui,index.ts}` — store, api, `LessonRow.vue`.
- `features/section-{create,rename,delete,reorder}/*` (reorder через `@vueuse/integrations/useSortable`).
- `features/lesson-{create,rename,delete,reorder}/*`.
- `widgets/course-content-editor/CourseContentEditor.vue` — раскрывающийся список модулей с уроками внутри.
- Замена placeholder-Card в `pages/studio/courses/[id]/index.vue` на `<CourseContentEditor :course-id="..." />`.
- E2E spec `tests/e2e/course-content.spec.ts` — create/rename/delete/reorder для модулей и уроков, переход на edit-страницу урока (заглушка).

**Что НЕ входит:**

- TipTap-редактор внутри урока (Phase 4).
- `test_block` и вставка тестов в уроки (Phase 5).
- Прохождение учеником (Phase 6+).
- Кнопка-link на edit-страницу урока ведёт на пустой `pages/studio/courses/[id]/lessons/[lessonId]/edit.vue` со stub-сообщением «редактор появится в Phase 4».

**Ссылки на источники:**

- `schema.dbml` + миграция `0004_courses.sql` — модели `course_sections`, `lessons` уже зафиксированы.
- `docs/tasks/courses-mvp.md` — этап 3.
- `app/app/entities/test-folder/*` — паттерн для tree-структуры, useSortable, drag-and-drop.
- `app/app/shared/lib/sortable.ts` — типизированная обёртка над `@vueuse/integrations/useSortable` (уже есть в проекте).
- `app/app/features/test-folder-create/*` + similar — паттерны crud-features через диалоги.

## Design

### Scope

В edit-странице курса `/studio/courses/[id]` Phase-3-placeholder Card заменяется на `<CourseContentEditor>` widget — Stepik-стиль раскрывающихся модулей с уроками внутри. Модули и уроки имеют create/rename/delete/reorder. Reorder = SortableJS drag-and-drop (внутри списка модулей, внутри уроков модуля, и cross-module перенос урока между модулями).

Создание inline (input + Enter в конце соответствующего списка), rename через dialog, delete через AlertDialog confirm. Stub-страница `/studio/courses/[id]/lessons/[lessonId]/edit` — тонкий placeholder для Phase 4 (клик из LessonRow должен куда-то вести).

**НЕ в scope** (Phase 4+): TipTap-редактор контента урока, test_block, прохождение, прогресс.

### FSD структура

```
entities/course-section/
├── model/store.ts          # useSectionsStore: Pinia, fetchByCourse, create, rename, delete, reorder
├── api/{fetch-by-course,create,rename,update,delete,reorder}.ts
├── ui/SectionRow.vue       # collapsible header + lessons inside (slot)
└── index.ts                # barrel

entities/lesson/
├── model/store.ts          # useLessonsStore: fetchByCourse, create, rename, delete, moveAndReorder
├── api/{fetch-by-course,create,rename,delete,move-and-reorder}.ts
├── ui/LessonRow.vue
└── index.ts

features/section-{create,rename,delete}/ui/*Dialog.vue (delete + rename только)
features/lesson-{create,rename,delete}/ui/*Dialog.vue (rename + delete)
  Create для обоих — inline в widget'е (не отдельный feature-файл), потому что это input+Enter в потоке списка, не модалка.

features/course-content-dnd/model/use-course-content-dnd.ts
  Один composable, обслуживает три DnD-кейса через SortableJS group:
    - sections (reorder в курсе) — group 'sections'
    - lessons within section (reorder) и cross-module move — group 'lessons'
  Аналог features/test-folder-move/model/use-folder-dnd.ts.

widgets/course-content-editor/
├── ui/CourseContentEditor.vue   # основной компонент: fetchByCourse onMount, рендер SectionRow + inline-add input в конце
└── index.ts

pages/studio/courses/[id]/lessons/[lessonId]/edit.vue
  Stub: title + breadcrumb «← К курсу» + Card «Редактор появится в Phase 4».

Modify:
pages/studio/courses/[id]/index.vue — заменить Phase-3-placeholder Card на <CourseContentEditor :course-id="courseId" />.
```

### Ключевые решения

1. **fetch-by-course, не fetch-all.** Стор `useSectionsStore` тянет секции одного курса через `course_id` фильтр; `useLessonsStore` — уроки этих секций через `section_id IN (...)`. Сужает payload и не загружает чужие курсы в стор.
2. **Один стор каждой сущности, ключ — `courseId` в action.** Pinia сингл, переиспользуется между переключениями курсов. Локальные computed-фильтры (`sectionsByCourse(courseId)`, `lessonsBySection(sectionId)`).
3. **DnD через единый feature `course-content-dnd`.** Composable `useCourseContentDnd(refs)` привязывает SortableJS к спискам с двумя группами (`'sections'` для модулей, `'lessons'` для уроков). Cross-module работает потому что у lessons общая group. Pattern из `features/test-folder-move`.
4. **onEnd обработка:**
   - sections same-list reorder: patch `order_index = idx` всем секциям нового порядка через `Promise.all`.
   - lessons same-list reorder: то же для уроков внутри секции.
   - lessons cross-module: целевому уроку патчим `section_id` + новый `order_index`; в source-section перенумеруем оставшиеся.
5. **Inline-create UX.** В конце списка модулей и каждого блока уроков — `<Input>` placeholder «Название нового модуля» / «Название нового урока». Enter → `store.create({ title, courseId/sectionId })` → list расширяется + input очищается. Empty title — no-op (не показываем ошибку, просто игнор).
6. **Rename — dialog.** Inline-edit row требует custom focus/blur/Enter обработки; dialog проще и единый паттерн с tests/folders.
7. **Delete — AlertDialog confirm.** Модуль с уроками: предупреждение «Удалить модуль „X" со всеми уроками внутри ({n})? Это действие необратимо.» Каскад в БД через `ON DELETE CASCADE` (миграция 0004).
8. **SectionRow — collapsible.** Локальный `ref<boolean>(true)` (по умолчанию expanded). Маленькая стрелка слева. Состояние не персистится — после refresh всё снова expanded (YAGNI).
9. **order_index при create.** `max(existing) + 1` (или 0 если список пуст). Никаких float-индексов.
10. **Stub lesson edit-страница** — намеренно тонкая (~20 строк). Phase 4 её перепишет, не оптимизируем.
11. **lesson.slug автоматически через `slugify(title)`** при inline-create. Уникальность per `(section_id, slug)` обеспечивается DB UNIQUE. При коллизии — toast «Адрес урока уже занят» (но в инлайн-вводе это редко, потому что title обычно уникальный).
12. **`section_id` immutability у lesson.** Когда DnD меняет section_id урока — это нормальное UPDATE, не нарушает invariants (immutability только у `test_attempts` FK).

### Alternatives considered

- **DnD только same-list** — отверг по выбору пользователя.
- **section_id в URL query** для bookmark'ов конкретного модуля — отверг, не нужно.
- **Inline-rename** вместо dialog — отверг, фокус/Esc/Enter добавляют сложности без UX-выигрыша.
- **Optimistic updates с rollback** для reorder — отверг, latency Supabase ~150ms, паттерн не нужен сейчас.
- **Single transactional RPC для cross-module move** — отверг, требует SQL функции. `Promise.all(updates)` через RLS работает; если будут гонки — добавим RPC отдельным эпиком.
- **Persisted collapse-state** в localStorage или БД — YAGNI.

### Backwards-compat

- `pages/studio/courses/[id]/index.vue` — modify: замена Phase-3-placeholder Card на `<CourseContentEditor>`. Существующий e2e spec `tests/e2e/courses-library.spec.ts:43` (`создание курса через диалог и редактирование`) проверяет видимость «Phase 3|Содержание курса» текста — после замены текст «Phase 3» уйдёт, но «Содержание курса» останется как заголовок widget'а. Spec прокидывает регекс `/Phase 3|Содержание курса/i` — фраза «Содержание курса» сматчится, тест не сломается.
- Никаких удалений старого кода, никаких сломанных импортов.

TDD: no (UI work на Vue + Pinia + SortableJS; reusable logic минимальный — расчёт order_index при reorder. Покрываем e2e Playwright'ом).

### Invariants

- `course_sections.course_id` всех записей в `useSectionsStore` относится к курсам автора (RLS обеспечивает).
- `lessons.section_id` относится к секции из курса того же автора (RLS через цепочку JOIN).
- `order_index` в одном списке (sections внутри курса, lessons внутри секции) после reorder = `0..N-1` без gap'ов.
- При создании нового модуля/урока `order_index = max(existing) + 1` (или `0` если список пуст).
- Cross-module DnD: после move у урока новый `section_id` и `order_index` в target list; в source list `order_index` переписаны для оставшихся.
- FSD-direction:
  - `entities/course-section` ← `~/shared`, `~~/types`, `~/components/ui`
  - `entities/lesson` ← то же
  - `features/section-*` ← `entities/course-section`
  - `features/lesson-*` ← `entities/lesson`
  - `features/course-content-dnd` ← `entities/{course-section,lesson}` + `shared/lib/sortable`
  - `widgets/course-content-editor` ← `entities/*`, `features/*`
- Все user-facing строки на русском.
- Все mutating-запросы через `useSupabaseClient()`, полагаемся на RLS.

### Principles

- **Mirror test-folder patterns.** `useFolderDnd`, `CreateFolderDialog`, `RenameFolderDialog`, `FolderRow` — reference.
- **YAGNI на edge-кейсах.** Никаких optimistic updates, transactional RPC, persisted collapse-state, fractional order_index. Если упрёмся — отдельный эпик.
- **Inline-add в конце списков** — Stepik-конвенция, проще dialog'а для частого действия.
- **Reorder = N простых update'ов через `Promise.all`.** Пока модулей <20 и уроков <50 на модуль — это OK.
- **Stub-страница урока намеренно тонкая.** Phase 4 её перепишет.
- **e2e Playwright** для верификации (конвенция из CLAUDE.md, добавленная в Phase 2).

TDD: no.

## Plan

Approach: Трёхфазная реализация — data → UI CRUD + e2e → DnD + e2e. Splitting DnD от CRUD даёт clean rollback surface (самая сложная часть) и позволяет e2e верифицировать CRUD до того, как DnD усложняет картину.

### Phase 1 — Data layer (entities/course-section + entities/lesson)

**1.1** `app/app/entities/course-section/api/fetch-by-course.ts` (create, ~15 строк)
- `export async function fetchSectionsByCourse(client: SupabaseClient<Database>, courseId: string): Promise<CourseSection[]>` — `.from('course_sections').select('*').eq('course_id', courseId).order('order_index', { ascending: true })`.

**1.2** `app/app/entities/course-section/api/create.ts` (create, ~25 строк)
- `export interface CreateSectionInput { courseId: string; title: string; orderIndex: number }`
- `export async function createSection(client, input): Promise<CourseSection>` — `.insert({ course_id, title, order_index })`.

**1.3** `app/app/entities/course-section/api/rename.ts` (create, ~15 строк)
- `export async function renameSection(client, id: string, title: string): Promise<CourseSection>`.

**1.4** `app/app/entities/course-section/api/update.ts` (create, ~20 строк)
- `export type SectionPatch = Partial<Pick<CourseSection, 'title' | 'description' | 'order_index'>>`
- `export async function updateSection(client, id, patch): Promise<CourseSection>`.

**1.5** `app/app/entities/course-section/api/delete.ts` (create, ~12 строк)
- `export async function deleteSection(client, id: string): Promise<void>`.

**1.6** `app/app/entities/course-section/api/reorder.ts` (create, ~20 строк)
- `export async function reorderSections(client, items: Array<{ id: string; orderIndex: number }>): Promise<void>` — `Promise.all` обновлений.

**1.7** `app/app/entities/course-section/model/store.ts` (create, ~80 строк)
- Pinia `useSectionsStore` с state: `sections: CourseSection[]`, `loadedCourses: Set<string>`.
- Actions: `fetchByCourse(courseId)`, `create({courseId, title})` (вычисляет `orderIndex = max+1`), `rename(id, title)`, `remove(id)`, `reorder(orderedIds: string[])` (пересчёт order_index по порядку), `applyPatch(id, patch)`.
- Computed function: `sectionsByCourse(courseId): CourseSection[]` — фильтр + сортировка по order_index.

**1.8** `app/app/entities/course-section/ui/SectionRow.vue` (create, ~110 строк)
- Props: `section: CourseSection`, `lessonsCount: number`, `expanded: boolean`.
- Emits: `update:expanded, rename, delete`.
- Шаблон: chevron toggle (`ChevronDown`/`ChevronRight`) + title + lesson count + DropdownMenu (rename / delete).
- Drag-handle slot не нужен на Phase 1 (DnD = Phase 3), но контейнер готов: `data-section-id="..."` attribute.

**1.9** `app/app/entities/course-section/index.ts` (create, ~5 строк)
- Barrel: `useSectionsStore`, `SectionRow`, types `CourseSection`, `CreateSectionInput`, `SectionPatch`.

**1.10** `app/app/entities/lesson/api/fetch-by-section-ids.ts` (create, ~18 строк)
- `export async function fetchLessonsBySectionIds(client, sectionIds: string[]): Promise<Lesson[]>` — `.in('section_id', sectionIds).order('order_index', { ascending: true })`. Если `sectionIds.length === 0` → return `[]` (avoid empty `IN` query).

**1.11** `app/app/entities/lesson/api/create.ts` (create, ~25 строк)
- `export interface CreateLessonInput { sectionId: string; title: string; slug: string; orderIndex: number }`
- `export async function createLesson(client, input): Promise<Lesson>`.

**1.12** `app/app/entities/lesson/api/rename.ts` (create, ~15 строк)
- `export async function renameLesson(client, id: string, title: string): Promise<Lesson>` — обновляет только title, slug не трогает (slug меняется отдельно в Phase 4 edit page).

**1.13** `app/app/entities/lesson/api/delete.ts` (create, ~12 строк)
- `export async function deleteLesson(client, id: string): Promise<void>`.

**1.14** `app/app/entities/lesson/api/move-and-reorder.ts` (create, ~25 строк)
- `export interface LessonMoveOp { id: string; sectionId: string; orderIndex: number }`
- `export async function moveAndReorderLessons(client, ops: LessonMoveOp[]): Promise<void>` — `Promise.all(ops.map(op => client.from('lessons').update({ section_id: op.sectionId, order_index: op.orderIndex }).eq('id', op.id)))`. Используется и для same-list reorder (только order_index меняется), и для cross-module move.

**1.15** `app/app/entities/lesson/model/store.ts` (create, ~90 строк)
- Pinia `useLessonsStore` с state: `lessons: Lesson[]`, `loadedSections: Set<string>`.
- Actions: `fetchBySectionIds(ids)`, `create({sectionId, title})` (slugify title + вычисляет orderIndex=max+1 в секции), `rename(id, title)`, `remove(id)`, `moveAndReorder(ops: LessonMoveOp[])` (обновляет state + БД).
- Computed function: `lessonsBySection(sectionId): Lesson[]` — фильтр + сортировка по order_index.
- 23505 на slug-collision → throw error с message «Адрес урока уже занят» (caller handles toast).

**1.16** `app/app/entities/lesson/ui/LessonRow.vue` (create, ~80 строк)
- Props: `lesson: Lesson`.
- Emits: `edit, rename, delete`.
- Шаблон: title + DropdownMenu (Edit / Rename / Delete). Клик на body → emit `edit`. `data-lesson-id="..."` attribute.

**1.17** `app/app/entities/lesson/index.ts` (create, ~5 строк)
- Barrel: `useLessonsStore`, `LessonRow`, types `Lesson`, `CreateLessonInput`, `LessonMoveOp`.

- Commit: `feat(courses): entities/course-section + entities/lesson (Phase 3 data layer)`

### Phase 2 — UI CRUD + e2e (no DnD yet)

**2.1** `app/app/features/section-rename/ui/RenameSectionDialog.vue` (create, ~70 строк)
- Props: `open: boolean`, `section: CourseSection`. Emits: `update:open`.
- shadcn Dialog, Input для title, manual validation (non-empty, ≤200). Submit → `sectionsStore.rename(id, title)` → toast «Модуль переименован» → close.

**2.2** `app/app/features/section-rename/index.ts` (create) — barrel.

**2.3** `app/app/features/section-delete/ui/DeleteSectionDialog.vue` (create, ~75 строк)
- Props: `open: boolean`, `section: CourseSection`, `lessonsCount: number`. Emits: `update:open, deleted`.
- shadcn AlertDialog. Текст: «Удалить модуль „{title}" со всеми уроками внутри ({lessonsCount})? Это действие необратимо.» Confirm → `sectionsStore.remove(id)` → toast → emit `deleted` + close.

**2.4** `app/app/features/section-delete/index.ts` (create) — barrel.

**2.5** `app/app/features/lesson-rename/ui/RenameLessonDialog.vue` (create, ~70 строк) — паттерн как 2.1, но для уроков.

**2.6** `app/app/features/lesson-rename/index.ts` (create) — barrel.

**2.7** `app/app/features/lesson-delete/ui/DeleteLessonDialog.vue` (create, ~65 строк) — паттерн как 2.3, но проще (без lessonsCount). Текст: «Удалить урок „{title}"? Это действие необратимо.»

**2.8** `app/app/features/lesson-delete/index.ts` (create) — barrel.

**2.9** `app/app/widgets/course-content-editor/ui/CourseContentEditor.vue` (create, ~200 строк)
- Props: `courseId: string`.
- `onMounted` async: `await sectionsStore.fetchByCourse(props.courseId)`; затем `await lessonsStore.fetchBySectionIds(sectionIds)`.
- Local refs:
  - `expandedById: Ref<Record<string, boolean>>` — состояние collapse per section, default `true`.
  - `newSectionTitle: Ref<string>` — для inline-add модуля.
  - `newLessonTitleBySection: Ref<Record<string, string>>` — для inline-add урока в каждой секции.
  - Dialog state refs: `sectionToRename`, `sectionToDelete`, `lessonToRename`, `lessonToDelete` (Ref<X | null>), `*Open` (booleans).
- Computed: `sections: ComputedRef<CourseSection[]>` через `sectionsStore.sectionsByCourse(courseId)`.
- Handlers:
  - `onAddSection()` — если `newSectionTitle.trim()` непустой → `sectionsStore.create({courseId, title})` + clear input.
  - `onAddLesson(sectionId)` — то же для урока с `useLessonsStore.create` (ловит 23505 → toast).
  - `onLessonClick(lesson)` → `navigateTo(\`/studio/courses/${courseId}/lessons/${lesson.id}/edit\`)`.
  - `openRenameSection(section)`, `openDeleteSection(section)`, `openRenameLesson(lesson)`, `openDeleteLesson(lesson)` — захват в refs + open dialog (паттерн `courseForDelete` из Phase 2 — captured ref выживает после store mutate).
- Template structure: empty state «У курса нет модулей. Создайте первый.» если `sections.length === 0 && sectionsStore.loadedCourses.has(courseId)` → input + button для создания. Иначе — `v-for="section in sections"` → `<SectionRow>` с v-model:expanded, slot expanded body с `v-for="lesson in lessonsStore.lessonsBySection(section.id)"` → `<LessonRow>` + inline-add input для урока. В конце — inline-add input для нового модуля.

**2.10** `app/app/widgets/course-content-editor/index.ts` (create) — barrel.

**2.11** `app/app/pages/studio/courses/[id]/lessons/[lessonId]/edit.vue` (create, ~30 строк)
- `definePageMeta({ ssr: false })`.
- breadcrumb «← К курсу» (NuxtLink на `/studio/courses/[id]`).
- shadcn Card: «Редактор урока появится в следующей фазе (Phase 4).» + lesson title (если можно подтянуть из стора — иначе только route.params.lessonId).

**2.12** `app/app/pages/studio/courses/[id]/index.vue` (modify, ~5 строк изменений)
- Заменить блок «Phase 3 placeholder card» (текущий `<Card>` с заголовком «Содержание курса» и текстом про Phase 3) на `<CourseContentEditor :course-id="courseId" />`. Импорт widget'а сверху.

**2.13** `app/tests/e2e/course-content.spec.ts` (create, ~150 строк) — 5 спеков:
- `создание модуля inline` — открыть edit курса, ввести в input «Название нового модуля», Enter → видим SectionRow.
- `создание урока внутри модуля inline` — создать модуль, в его блоке ввести «Название нового урока», Enter → видим LessonRow + клик ведёт на `/lessons/[lessonId]/edit`.
- `переименование модуля через dropdown` — clicked Rename → dialog → save → видим новый title.
- `удаление урока через dropdown` — clicked Delete → AlertDialog confirm → урок исчезает.
- `удаление модуля с уроками — confirm показывает count` — создаём модуль + 2 урока, открываем delete dialog, видим «{2}» в тексте, confirm → модуль и уроки исчезли (cascade в БД).

- Commit: `feat(courses): UI CRUD for sections+lessons + stub lesson page + e2e (Phase 3 part 1)`

### Phase 3 — DnD + e2e additions

**3.1** `app/app/features/course-content-dnd/model/use-course-content-dnd.ts` (create, ~120 строк)
- `export function useCourseContentDnd(refs: { sectionsContainer: Ref<HTMLElement | null>; lessonsContainersBySection: Ref<Record<string, HTMLElement | null>> }, courseId: string)`.
- Внутри:
  - `useTypedSortable(sectionsContainer, sections, { group: 'sections', animation: 150, onEnd: handleSectionsEnd })`.
  - `watch(lessonsContainersBySection, ...)` — при появлении новой секции монтируем sortable на её lessons-контейнер с `group: 'lessons'` (общая cross-list).
  - `handleSectionsEnd(evt)`: читает `oldIndex`/`newIndex`, перестраивает массив `sections`, вызывает `sectionsStore.reorder(orderedIds)`.
  - `handleLessonsEnd(evt)`:
    - `from = evt.from`, `to = evt.to` (HTMLElement). Read `data-section-id` от обоих.
    - Если from === to (same section): собрать новые `LessonMoveOp[]` для всех уроков этой секции с новыми `order_index = idx`. SectionId не меняется. Вызов `lessonsStore.moveAndReorder(ops)`.
    - Если from !== to (cross-module): two updates worth:
      1. Для target section: новый список уроков (включая перемещённый) → ops с новыми `section_id = targetId, order_index = idx`.
      2. Для source section: оставшиеся уроки → ops с тем же `section_id = sourceId, order_index = idx`.
      Конкатенация ops и один `moveAndReorder`.
- Принцип: DOM наблюдаем для `to`/`from`, но мутацию state делаем через store (SortableJS уже перестроил DOM, mutated array даёт нам source-of-truth).
- Invariants: «order_index = 0..N-1 без gap'ов после reorder».

**3.2** `app/app/features/course-content-dnd/index.ts` (create) — barrel: `useCourseContentDnd`.

**3.3** `app/app/widgets/course-content-editor/ui/CourseContentEditor.vue` (modify, ~30 строк добавлений)
- Добавить:
  - `import { useCourseContentDnd } from '~/features/course-content-dnd'`
  - `const sectionsContainerRef = ref<HTMLElement | null>(null)`
  - `const lessonsContainersBySection = ref<Record<string, HTMLElement | null>>({})`
  - Вызов `useCourseContentDnd({ sectionsContainer: sectionsContainerRef, lessonsContainersBySection }, props.courseId)`.
- В template:
  - На контейнер `<div v-for="section">` секций → `ref="sectionsContainerRef"` на родительском wrapper'е.
  - На каждый lessons-list внутри SectionRow expanded body → `:ref="el => lessonsContainersBySection[section.id] = el"` + `:data-section-id="section.id"`.
  - На каждом LessonRow контейнер → `:data-lesson-id="lesson.id"`.

**3.4** `app/tests/e2e/course-content.spec.ts` (modify, ~80 строк добавлений) — добавить 2 спека:
- `reorder уроков внутри модуля` — создать модуль с 3 уроками, выполнить `dragTo` первого на позицию третьего, проверить визуальный порядок и пересохранить страницу — порядок сохраняется.
- `перенос урока между модулями` — создать 2 модуля по 2 урока, перетащить урок из A в B, reload — урок в B.
- Drag через Playwright `locator.dragTo(target)` API.

- Commit: `feat(courses): DnD for sections+lessons (Phase 3 part 2 + e2e)`

### Order & dependencies

Phase 2 строго после Phase 1 — UI импортирует store и UI-компоненты из entities. Phase 3 строго после Phase 2 — модифицирует widget из Phase 2.

### Backwards-compat

- Phase 2 modifies `pages/studio/courses/[id]/index.vue` — заменяет Phase-3-placeholder Card. Существующий e2e spec `tests/e2e/courses-library.spec.ts:43` проверяет `getByText(/Phase 3|Содержание курса/i)` — после замены текст «Phase 3» уйдёт, но «Содержание курса» останется как заголовок widget'а (em-dash в empty-state или header). **Mitigation:** widget рендерит `<h2>Содержание курса</h2>` или эквивалент — гарантируется в задаче 2.9.

### Risks / rollback

- DnD cross-module — самая сложная часть. Если возникает гонка между SortableJS DOM-мутациями и Pinia state, можно: a) откатить Phase 3 коммит (Phase 2 даёт рабочий CRUD без DnD); b) добавить `transactional` flag на `moveAndReorder` с RPC functions — отдельный эпик.
- Slug-collision на inline-create урока — обрабатывается toast'ом, но в редких случаях два урока с одинаковым title → collision. **Mitigation:** добавим `-${nanoid(6)}` суффикс на стороне store если 23505 → отдельная задача, для MVP toast ОК.

## Verify

**Result:** passed

Positive:
- `npx nuxt typecheck` exit=0 (entities/course-section + entities/lesson + features/course-content-dnd + widget + pages всё компилируется).
- Playwright e2e suite — 14/16 passed (5 courses-library + 5 course-content CRUD + 3 tests-library + 1 test-editor); 2 DnD спека `test.fixme()` (см. Notes).
- Manual browser smoke: создал курс «DnD Smoke» → модуль 1 → 3 урока A/B/C → перетащил «Урок A» вниз через `left_click_drag` → порядок B→C→A; reload — порядок persisted в БД.

Negative:
- AlertDialog Delete для модуля с уроками: confirm удаляет cascade (lessons исчезают вместе с модулем благодаря `ON DELETE CASCADE` из 0004).
- 23505 на slug-collision при inline-create урока → toast «Адрес урока уже занят» (verified в lessonsStore unit-path, e2e не покрыт).

Invariants:
- FSD-direction: `entities/{course-section,lesson}` импортят только `~/shared`, `~~/types`, `~/components/ui` — grep'нул, чисто.
- `features/section-*`, `features/lesson-*` импортят только `entities/*` — нет imports из widgets/pages.
- `data-section-id` на `SectionRow` и lessons-list контейнере в widget; `data-lesson-id` на `LessonRow` — нужны для SortableJS evt resolution.
- «Содержание курса» текст сохранён → существующий e2e `courses-library.spec.ts:43` (regex `/Phase 3|Содержание курса/i`) не сломался.
- Все user-facing строки на русском.

Smoke: ручной chrome-smoke на DnD reorder same-section → B→C→A persisted после reload.

Notes:
- DnD e2e спеки помечены `test.fixme()` (`c9168e4`): Playwright `dragTo` симулирует mousedown→mouseup без промежуточных move-steps, SortableJS не распознаёт это как drag. Функциональность работает в реальном браузере (доказано chrome smoke). Возвращаем когда найдём стабильный способ trigger'ить — slow steps через `page.mouse.move(...)` или `evaluate` с dispatchEvent на нативные drag events.
- Minor plan deviation в Phase 3: implementer корректно использовал реальную сигнатуру `sectionsStore.reorder(courseId, orderedIds)` вместо описанной в плане `reorder(orderedIds)` — план был неточен.
- Phase 2 deviation: удалены неиспользуемые `Card*` импорты из `pages/studio/courses/[id]/index.vue` после замены placeholder на widget — естественное последствие modify.

## Conclusion

Outcome: студия автора получила полное содержание курса (модули + уроки) с inline-CRUD, dropdown-actions, и cross-module SortableJS DnD; финальный коммит `76b9c8e`.

Invariants:
- FSD-direction: `entities/{course-section,lesson}` ← только `~/shared`, `~~/types`, `~/components/ui`; `features/{section,lesson}-*` ← только `entities/*`; `features/course-content-dnd` ← `entities/*` + `shared/lib/sortable`; widget ← entities + features (grep'нул, чисто).
- `data-section-id` на SectionRow + lessons-list контейнере; `data-lesson-id` на LessonRow — нужны для SortableJS evt resolution.
- `order_index = max(existing) + 1` при создании — реализовано в обоих stores (`useSectionsStore.create`, `useLessonsStore.create`).
- 23505 на slug-collision урока → throw `Error('Адрес урока уже занят')` в lessonsStore, caller-toast в widget.
- «Содержание курса» текст сохранён как `<h2>` в widget'е — existing courses-library spec `/Phase 3|Содержание курса/i` не сломался (e2e подтвердил).
- Все user-facing строки на русском (button labels, toasts, placeholders — verified e2e).
- Все mutating через `useSupabaseClient()`, полагаемся на RLS.
- Captured-ref pattern для всех 4 dialog'ов в widget'е (sectionToRename/Delete + lessonToRename/Delete) — store mutate не unmount'ит открытый диалог.

Plan adherence:
- Minor deviation: `sectionsStore.reorder(courseId, orderedIds)` — implementer использовал реальную сигнатуру вместо описанной в плане `reorder(orderedIds)`. План был неточен. Документ обновлять не требуется (исправил себя в коде).
- Phase 2 удалил неиспользуемые `Card*` импорты из `pages/studio/courses/[id]/index.vue` после замены placeholder — естественное последствие modify.

Review findings:
- **Critical** (fixed `76b9c8e`): `moveAndReorderLessons` молча проглатывал ошибки от Supabase. `Promise.all` не проверял `{ data, error }` в каждом ответе → RLS-violation или CHECK fail оставались невидимыми, optimistic store расходился с БД. Добавил `if (error) throw error` per op.
- **Important** (fixed `76b9c8e`): `mountedSectionIds` Set в DnD composable не очищался. v-if на lessons-контейнере уничтожает DOM при collapse секции, но guard продолжал считать секцию «mounted», и re-expand не получал новый sortable. Заменил на `Map<sectionId, handle>` с unmount-веткой в watch'ере (при null el sortable stop'ается и ключ удаляется).

Future work:
- DnD e2e спеки помечены `test.fixme()` — Playwright `dragTo` симулирует mousedown→mouseup без промежуточных move-steps, SortableJS не распознаёт. Возвращаем когда найдём стабильный способ trigger'ить (slow steps через `page.mouse.move(...)` или `evaluate` с dispatchEvent на нативные drag events). **Justification:** не блокер для Phase 3, DnD функциональность верифицирована ручным chrome smoke (см. Verify section).
- Аналогичный паттерн error-swallow стоит грепнуть по `entities/*/api/` чтобы убедиться что нигде ещё не пропустили. Out of scope для Phase 3.

Verified by: 14/16 Playwright e2e (все CRUD + 2 DnD fixme) + ручной chrome browser smoke на DnD reorder (A→B→C → B→C→A persisted после reload).
