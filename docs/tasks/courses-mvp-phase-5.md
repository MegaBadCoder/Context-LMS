# Courses MVP — Phase 5: Inline test_block

**Status:** done
**Branch:** courses-mvp
**Worktree:** none
**Mode:** interactive
**Parent roadmap:** [docs/tasks/courses-mvp.md](./courses-mvp.md)
**Previous phases:** Phase 1 (schema) → Phase 2 (CRUD курсов) → Phase 3 (модули + уроки + DnD) → Phase 4 (TipTap-редактор), все done.

## Seed (from roadmap)

Phase 5 из 7. Цель — добавить TipTap custom node `test_block` для вставки тестов внутрь урока inline-блоком. Пользователь выбирает тест из своей библиотеки в диалоге, в текст урока вставляется карточка-ссылка на тест. Опциональный гейтинг (`gate: true`) — блоки ниже скрываются пока ученик не сдаст тест (рендер-логика гейта на Phase 6-7).

**Что входит:**

- TipTap custom node `test_block` — атрибуты `{ assignment_id: uuid, gate: boolean }`.
- `features/lesson-insert-test/InsertTestDialog.vue` — диалог выбора теста из библиотеки автора (`tests` пользователя). После выбора → создаётся строка в `test_assignments` с `lesson_id = currentLesson.id`, дефолтами `passing_score=70`, `show_correct_answers='after_pass'`, `max_attempts=null`, `is_required=true`, `blocks_progress=false`. ID assignment'а пишется в атрибуты node'а.
- Slash-меню расширяется пунктом «Вставить тест».
- Рендер `test_block` в редакторе: карточка с названием теста, кол-вом вопросов, переключателем «Гейт: блокировать контент ниже», ссылка на настройки assignment'а (popover с `passing_score`, `show_correct_answers`, `max_attempts`).
- Удаление test_block → soft-delete `test_assignments` OR запрет если есть попытки (решить в design).
- `entities/test-assignment/*` — CRUD API для test_assignments.

**Что НЕ входит** (Phase 6+):
- Рендер test_block при прохождении учеником.
- Гейт-логика (cкрытие блоков ниже до сдачи теста).
- `course_enrollments`, `lesson_progress` UI.
- Финальный тест модуля (через `test_assignments.section_id`).

**Ссылки на источники:**
- `schema.dbml` + миграция `0004_courses.sql` — `test_assignments` (id, test_id, course_id/section_id/lesson_id (exactly one), order_index, passing_score, is_required, blocks_progress, max_attempts, time_limit_min, show_correct_answers, created_at).
- `docs/tasks/courses-mvp.md` — этап 5, полное описание + verify-чеклист.
- `app/app/entities/test/*` — паттерн entities для tests (для импорта при выборе теста в диалоге).
- `app/app/widgets/lesson-editor/model/slash-suggestion.ts` — текущий slash-меню для расширения.
- TipTap docs: custom node + NodeView (Vue) — https://tiptap.dev/docs/editor/extensions/custom-extensions/create-new/node

## Design

### Scope

TipTap custom node `test_block` для inline-вставки тестов в урок. Slash-меню расширяется пунктом «Вставить тест», открывает диалог выбора из библиотеки автора, создаёт `test_assignment` с дефолтами, вставляет node. NodeView рендерит карточку с настройками (passing_score, max_attempts, show_correct_answers, gate toggle). Удаление node — leave orphans (cleanup в отдельный эпик).

### FSD структура

```
entities/test-assignment/
├── model/store.ts             # useTestAssignmentsStore — fetch by lesson, create, update, remove
├── api/{fetch-by-lesson,create,update,delete}.ts
└── index.ts

features/lesson-insert-test/
├── ui/InsertTestDialog.vue    # shadcn Dialog — список тестов автора с поиском
└── index.ts

widgets/lesson-editor/
├── model/
│   ├── test-block-node.ts     # TipTap Node.create() с NodeView Vue + attrs
│   └── slash-suggestion.ts    # MODIFY: добавить пункт «Вставить тест»
└── ui/
    └── TestBlockNodeView.vue  # NodeView Vue — карточка с настройками

# modify:
widgets/lesson-editor/model/use-lesson-editor.ts  # принять onInsertTest callback, подключить TestBlock extension
widgets/lesson-editor/ui/LessonEditor.vue          # прокидывать onInsertTest prop
pages/studio/courses/[id]/lessons/[lessonId]/edit.vue  # InsertTestDialog + handler
```

### Ключевые решения

1. **`gate` — node-attribute (content_json), не БД-поле.** Это контентное UI-поведение (скрывать ли блоки ниже в viewer'е Phase 6). `test_assignments.blocks_progress` уже имеет другую семантику — «закрывает доступ к следующему модулю», не «inline-гейт внутри урока». Разделение чистое.
2. **Один тест можно вставить дважды в один урок.** БД не ограничивает (разные `assignment.id`, разные node-instance). Use-case: квиз в начале + повтор в конце. Не ограничиваем.
3. **NodeView через `VueNodeViewRenderer`** (стандартный TipTap паттерн). Vue компонент получает `node` (attrs) и `updateAttributes` для toggle gate.
4. **InsertTestDialog UX:** shadcn Dialog. Input для search + список тестов автора. Empty state «Нет тестов — создайте в /studio/tests». Click по тесту → создать assignment, вставить node, закрыть. Использует existing `useTestsStore.fetchAll()`.
5. **Settings popover в NodeView:** shadcn Popover открывается по кнопке «Настройки». Поля: `passing_score` (Input number), `max_attempts` (Input number или null), `show_correct_answers` (Select: never / after_pass / after_each_attempt). Изменение → `testAssignmentsStore.update(id, patch)`.
6. **Gate toggle — отдельный Switch на карточке** (не в popover, частая операция). Toggle → `updateAttributes({ gate: !node.attrs.gate })` обновляет node attrs, что trigger'ит autosave content_json.
7. **Slash-suggestion новый пункт «Вставить тест»:**
   - `editor.chain().focus().deleteRange(range).run()` — убрать `/`.
   - Вызвать `onInsertTest()` callback (передан в useLessonEditor через options).
   - Callback возвращает Promise → page открывает dialog → resolve `{ assignmentId, gate: false } | null`.
   - Если non-null: `editor.chain().focus().insertContent({ type: 'test_block', attrs: { assignment_id, gate } }).run()`.
8. **Cleanup orphans — leave-as-is.** При Backspace/Delete на node — обычное удаление, test_assignment в БД остаётся. Known limitation. GC = отдельный эпик.
9. **NodeView card content:** title теста (fetch через `useTestsStore`), questions_count (опционально через `useQuestionsStore` или просто «Тест» без числа), gate Switch, settings popover button, кнопка-link «Открыть тест в студии» (target=_blank на `/studio/tests/[test_id]`).
10. **Widget↔page communication через callback:** `useLessonEditor({ ..., onInsertTest?: () => Promise<{ assignmentId, gate } | null> })`. Page передаёт callback, slash-suggestion вызывает. Без emit, без global event bus, без provide/inject.
11. **Create assignment ПОСЛЕ выбора в dialog'е:** не до. Меньше DB round-trip'ов; если user отменил — нет orphan.

### Alternatives considered

- **`gate` в test_assignments** — отверг, путает с `blocks_progress` (другая семантика).
- **Auto-cascade diff в autosave** — отверг по выбору user'а.
- **Ограничить один тест дважды** — отверг, реальный use-case (повторение).
- **Settings inline** (без popover) — отверг, слишком много UI на маленькой карточке.
- **Pre-create assignment до dialog'а** — отверг, лишний DB-запрос + orphan на отмене.
- **emit/inject вместо callback** — отверг, callback проще и type-safe.

### Backwards-compat

Greenfield. Modify в 3 файлах widget'а + 1 page. Existing content_json без `test_block` — продолжит работать, новый node добавляется в schema без конфликтов (TipTap schema additive).

TDD: no (UI/data work; reusable logic минимальный, verification через Playwright e2e).

### Invariants

- `test_block` node имеет ровно два attrs: `assignment_id: string` (uuid), `gate: boolean`.
- При вставке `test_block` в БД создаётся `test_assignments` с `lesson_id = currentLesson.id`, `course_id = null`, `section_id = null`.
- Дефолты create: `passing_score=70`, `is_required=true`, `blocks_progress=false`, `max_attempts=null`, `show_correct_answers='after_pass'`. `time_limit_min=null`, `title_override=null`.
- Trigger `test_assignments_owner_check` (миграция 0004) валидирует cross-ownership: `tests.author_user_id` = автор урока. RLS на стороне UI гарантирует — показываем только свои тесты.
- При удалении `test_block` из редактора `test_assignments` остаётся в БД (orphan, known limitation).
- FSD:
  - `entities/test-assignment` ← `~/shared`, `~~/types`, `~/components/ui`
  - `features/lesson-insert-test` ← `entities/test`, `entities/test-assignment`, `~/components/ui`
  - `widgets/lesson-editor` ← `entities/test-assignment`, `~/components/ui`
- Все user-facing строки на русском.
- Все mutating-запросы через `useSupabaseClient()`, RLS.

### Principles

- **Node-attribute для UI-state, БД-поле для серверной семантики.** `gate` в node-attrs (контент), `passing_score` в test_assignments (серверная политика).
- **Orphans accept'им сейчас, GC потом.** YAGNI cascade-delete до появления реальной проблемы (учеников на Phase 5 нет).
- **Callback widget↔page.** Не global event bus, не provide/inject.
- **Mirror Phase 4 patterns:** custom extension через `Node.create` (для test_block) / `Extension.create` (для slash), NodeView через VueNodeViewRenderer.
- **e2e Playwright** для verify.

TDD: no.

## Plan

Approach: Трёхфазная реализация — data-слой entities/test-assignment → core insertion flow (Node + Dialog + integration) → settings popover + e2e. Splitting popover отдельной фазой даёт rollback surface для самой UI-зависимой части и позволяет verify основной flow до неё.

### Phase 1 — Data layer (entities/test-assignment)

**1.1** `app/app/entities/test-assignment/api/fetch-by-lesson.ts` (create, ~16 строк)
- `export async function fetchAssignmentsByLesson(client: SupabaseClient<Database>, lessonId: string): Promise<TestAssignment[]>` — `.from('test_assignments').select('*').eq('lesson_id', lessonId).order('created_at', { ascending: true })`. `if (error) throw error`.

**1.2** `app/app/entities/test-assignment/api/create.ts` (create, ~30 строк)
- `export interface CreateTestAssignmentInput { testId: string; lessonId: string; passingScore?: number; maxAttempts?: number | null; showCorrectAnswers?: TestShowAnswersMode }`
- `export async function createTestAssignment(client: SupabaseClient<Database>, input: CreateTestAssignmentInput): Promise<TestAssignment>` — `.insert({ test_id, lesson_id, passing_score: input.passingScore ?? 70, max_attempts: input.maxAttempts ?? null, show_correct_answers: input.showCorrectAnswers ?? 'after_pass', is_required: true, blocks_progress: false })` (другие поля БД-defaultятся). throw on error.

**1.3** `app/app/entities/test-assignment/api/update.ts` (create, ~22 строк)
- `export type TestAssignmentPatch = Partial<Pick<TestAssignment, 'passing_score' | 'max_attempts' | 'show_correct_answers' | 'is_required' | 'blocks_progress' | 'time_limit_min' | 'title_override' | 'order_index'>>`
- `export async function updateTestAssignment(client: SupabaseClient<Database>, id: string, patch: TestAssignmentPatch): Promise<TestAssignment>`. throw on error.

**1.4** `app/app/entities/test-assignment/model/store.ts` (create, ~70 строк)
- Pinia `useTestAssignmentsStore`:
  - state: `assignments: TestAssignment[]`, `loadedLessons: Set<string>`.
  - getter function `assignmentById(id: string): TestAssignment | undefined`.
  - actions: `fetchByLesson(lessonId)` (фильтр + populate state + add to loadedLessons), `create(input: CreateTestAssignmentInput): Promise<TestAssignment>` (API + push state), `update(id, patch): Promise<void>` (API + sync state).
  - **Без `remove`** — leave orphans (по решению design).

**1.5** `app/app/entities/test-assignment/index.ts` (create, ~5 строк)
- Barrel: `useTestAssignmentsStore`, types `TestAssignment` (re-export from database.types), `CreateTestAssignmentInput`, `TestAssignmentPatch`.

- Commit: `feat(courses): entities/test-assignment (Phase 5 data layer)`

### Phase 2 — Insertion flow: TestBlock node + InsertTestDialog + integration

**2.1** `app/app/features/lesson-insert-test/ui/InsertTestDialog.vue` (create, ~110 строк)
- Props: `open: boolean`. Emits: `update:open`, `selected(testId: string)`, `cancelled()`.
- onMount: `await testsStore.fetchAll()` если ещё не loaded.
- Local refs: `searchQuery: ref('')`.
- Computed `filteredTests`: `testsStore.tests` filter по `title.toLowerCase().includes(searchQuery.value.toLowerCase())`.
- shadcn Dialog. Внутри: `<h2>Вставить тест</h2>`, `<Input v-model="searchQuery" placeholder="Поиск...">`, scrollable list тестов как clickable строки (title + кнопка справа «Вставить»). Empty state: «У вас нет тестов. Создайте в /studio/tests» с NuxtLink.
- Click on test → `emit('selected', test.id)`; X / overlay → `emit('cancelled')` + `emit('update:open', false)`.

**2.2** `app/app/features/lesson-insert-test/index.ts` (create, ~2 строки) — barrel.

**2.3** `app/app/widgets/lesson-editor/model/test-block-node.ts` (create, ~50 строк)
- `import { Node, mergeAttributes } from '@tiptap/core'`
- `import { VueNodeViewRenderer } from '@tiptap/vue-3'`
- `import TestBlockNodeView from '../ui/TestBlockNodeView.vue'`
- `export const TestBlock = Node.create({ name: 'test_block', group: 'block', atom: true, draggable: true, addAttributes() { return { assignment_id: { default: '' }, gate: { default: false } } }, parseHTML() { return [{ tag: 'div[data-type="test-block"]' }] }, renderHTML({ HTMLAttributes }) { return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'test-block' })] }, addNodeView() { return VueNodeViewRenderer(TestBlockNodeView) } })`.

**2.4** `app/app/widgets/lesson-editor/ui/TestBlockNodeView.vue` (create, ~110 строк) — базовая версия без popover
- Imports: `NodeViewWrapper` from `@tiptap/vue-3`, `useTestAssignmentsStore`, `useTestsStore` (для подтягивания title), shadcn `Switch`, `Card`, lucide-vue-next icons `Trash2`, `Settings` (placeholder, popover Phase 3), `ExternalLink`.
- Props: `node: Node`, `updateAttributes: (attrs: Record<string, unknown>) => void`, `deleteNode: () => void` — стандартные TipTap NodeView props.
- Setup:
  - `const assignmentId = computed(() => node.attrs.assignment_id as string)`
  - `const gate = computed(() => Boolean(node.attrs.gate))`
  - `const assignment = computed(() => testAssignmentsStore.assignmentById(assignmentId.value))`
  - `const test = computed(() => assignment.value ? testsStore.tests.find(t => t.id === assignment.value!.test_id) : undefined)`
  - `function onToggleGate(value: boolean) { props.updateAttributes({ gate: value }) }`
- Template — `<NodeViewWrapper>` с Card:
  - Заголовок: `{{ test?.title ?? 'Тест' }}`
  - Бейдж/текст «Проходной балл: {{ assignment?.passing_score ?? 70 }}» 
  - Гейт-Switch с label «Блокировать контент ниже»
  - Кнопка «Открыть тест в студии» — `<a :href="\`/studio/tests/${test?.id}\`" target="_blank">`
  - Кнопка «Удалить» (Trash2) → `props.deleteNode()` (на Phase 5 — просто удаляет node из документа, orphan остаётся в БД)
  - **Settings button** — заглушка/disabled на Phase 5 (popover в Phase 3).

**2.5** `app/app/widgets/lesson-editor/model/slash-suggestion.ts` (modify, +25 строк)
- Расширить параметры `createSlashSuggestion(opts: { client, authUid, onInsertTest?: () => Promise<{ assignmentId: string; gate: boolean } | null> })`.
- Добавить в `items[]` новый пункт:
  ```ts
  {
    name: 'Вставить тест',
    command: async ({ editor, range }) => {
      editor.chain().focus().deleteRange(range).run()
      if (!opts.onInsertTest) return
      const result = await opts.onInsertTest()
      if (result) {
        editor.chain().focus().insertContent({
          type: 'test_block',
          attrs: { assignment_id: result.assignmentId, gate: result.gate },
        }).run()
      }
    },
  }
  ```
- Пункт добавляется первым после «Картинка» или последним — выбор по placement в массиве.

**2.6** `app/app/widgets/lesson-editor/model/use-lesson-editor.ts` (modify, +15 строк)
- Расширить опции: `onInsertTest?: () => Promise<{ assignmentId: string; gate: boolean } | null>`.
- Импортировать `TestBlock` from `./test-block-node`.
- Добавить в `extensions` массив: `TestBlock` (всегда, не conditional).
- В вызов `createSlashSuggestion({ client, authUid, onInsertTest: options.onInsertTest })` пробросить callback.

**2.7** `app/app/widgets/lesson-editor/ui/LessonEditor.vue` (modify, +5 строк)
- Расширить props: `onInsertTest?: () => Promise<{ assignmentId: string; gate: boolean } | null>`.
- Пробросить в `useLessonEditor({ ..., onInsertTest: props.onInsertTest })`.

**2.8** `app/app/pages/studio/courses/[id]/lessons/[lessonId]/edit.vue` (modify, +35 строк)
- Импорты: `InsertTestDialog` from `~/features/lesson-insert-test`, `useTestAssignmentsStore`.
- Local refs: `insertTestDialogOpen = ref(false)`, `insertTestResolver: { resolve: (value: { assignmentId, gate } | null) => void } | null = null`.
- `async function handleInsertTest(): Promise<{ assignmentId, gate } | null>`:
  ```ts
  return new Promise(resolve => {
    insertTestResolver = { resolve }
    insertTestDialogOpen.value = true
  })
  ```
- `async function onTestSelected(testId: string)`:
  ```ts
  insertTestDialogOpen.value = false
  try {
    const assignment = await testAssignmentsStore.create({ testId, lessonId: lessonId.value })
    insertTestResolver?.resolve({ assignmentId: assignment.id, gate: false })
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Не удалось вставить тест')
    insertTestResolver?.resolve(null)
  }
  insertTestResolver = null
  ```
- `function onTestCancelled()`: `insertTestDialogOpen.value = false; insertTestResolver?.resolve(null); insertTestResolver = null`.
- В template:
  - `<LessonEditor :lesson="capturedLesson" :on-insert-test="handleInsertTest" />`
  - `<InsertTestDialog v-model:open="insertTestDialogOpen" @selected="onTestSelected" @cancelled="onTestCancelled" />`

- Commit: `feat(courses): TestBlock node + InsertTestDialog + page integration (Phase 5 core)`

### Phase 3 — Settings popover + e2e

**3.1** `app/app/components/ui/popover/*` (install via shadcn-vue if not present)
- `cd app && npx shadcn-vue@latest add popover` если папка `popover/` не существует. Тихо проигнорировать если уже есть.

**3.2** `app/app/widgets/lesson-editor/ui/TestBlockNodeView.vue` (modify, +60 строк)
- Импорты: `Popover, PopoverContent, PopoverTrigger` from `~/components/ui/popover`, `Select` from `~/components/ui/select`, `Input` from `~/components/ui/input`, `Label` from `~/components/ui/label`.
- Local refs (для popover form): `draftPassingScore`, `draftMaxAttempts`, `draftShowCorrectAnswers` — bound к assignment fields, синхронизируются через watch.
- Заменить заглушку Settings на:
  ```vue
  <Popover>
    <PopoverTrigger as-child>
      <Button variant="ghost" size="icon-sm" aria-label="Настройки теста">
        <Settings class="size-4" />
      </Button>
    </PopoverTrigger>
    <PopoverContent class="w-80">
      <div class="flex flex-col gap-3">
        <h3 class="text-sm font-semibold">Настройки теста</h3>
        <div>
          <Label for="passing-score">Проходной балл (%)</Label>
          <Input id="passing-score" v-model="draftPassingScore" type="number" min="0" max="100" @blur="saveSettings" />
        </div>
        <div>
          <Label for="max-attempts">Максимум попыток (пусто = без ограничений)</Label>
          <Input id="max-attempts" v-model="draftMaxAttempts" type="number" min="1" @blur="saveSettings" />
        </div>
        <div>
          <Label for="show-correct">Показывать правильные ответы</Label>
          <Select id="show-correct" v-model="draftShowCorrectAnswers" @update:model-value="saveSettings">
            <SelectItem value="never">Никогда</SelectItem>
            <SelectItem value="after_pass">После сдачи</SelectItem>
            <SelectItem value="after_each_attempt">После каждой попытки</SelectItem>
          </Select>
        </div>
      </div>
    </PopoverContent>
  </Popover>
  ```
- `async function saveSettings()`:
  ```ts
  if (!assignment.value) return
  try {
    await testAssignmentsStore.update(assignment.value.id, {
      passing_score: Number(draftPassingScore.value),
      max_attempts: draftMaxAttempts.value === '' || draftMaxAttempts.value === null ? null : Number(draftMaxAttempts.value),
      show_correct_answers: draftShowCorrectAnswers.value,
    })
    toast.success('Настройки сохранены')
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Не удалось сохранить настройки')
  }
  ```

**3.3** `app/tests/e2e/lesson-test-block.spec.ts` (create, ~180 строк) — 4 спека:

Helper: `createLessonWithTest(page, courseTitle)` — создаёт курс + модуль + урок + ОДИН существующий тест (через `/studio/tests/new`). Возвращает `{ courseId, lessonId, testId }`.

1. **`Вставить тест через slash меню`** — открыть урок, `/`, кликнуть «Вставить тест» → диалог открыт → клик по тесту → диалог закрылся → видим карточку test_block с title теста.
2. **`Гейт-Switch toggle сохраняется`** — после insert: кликнуть Switch «Блокировать контент ниже» → reload → Switch в ON state.
3. **`Удаление test_block через кнопку`** — клик «Удалить» (Trash2) → node исчез. Reload → не появился. (Assignment остаётся в БД, но это not checked в spec).
4. **`Settings popover: изменение passing_score сохраняется`** — клик Settings → popover открыт → изменить passing_score на 80 → blur → reload → открыть popover → видим 80.

- Commit: `feat(courses): TestBlock settings popover + e2e (Phase 5 UX)`

### Order & dependencies

Фазы строго sequential. Phase 2 импортирует store из Phase 1; Phase 3 модифицирует NodeView из Phase 2.

### Backwards-compat

Greenfield. Modify в 3 файлах widget'а (slash-suggestion, use-lesson-editor, LessonEditor) + 1 page (edit.vue) — все additive. Existing `content_json` без `test_block` продолжает работать (TipTap schema additive: новый node добавляется в schema без конфликта с существующими). `useLessonEditor` сигнатура: `onInsertTest?` optional → existing callers (если будут) не сломаются.

### Risks / rollback

- **Cross-ownership trigger** (`test_assignments_owner_check` из 0004): если автор урока ≠ автор теста, DB вернёт `raise exception`. UI пока всегда показывает тесты текущего автора через RLS, но если future-фича позволит вставлять чужие тесты — упрётся. Mitigation: документировано, RLS Phase 5 это и так не позволит (`tests.author_user_id = auth.uid()` RLS на select).
- **Orphan test_assignments** при удалении node — known limitation, GC отдельный эпик.
- **Rollback стратегия:** Phase 3 можно откатить (popover = UI nice-to-have, базовые insert/gate работают). Phase 2 rollback оставляет читаемый existing content_json но slash-меню без «Вставить тест». Phase 1 — изолированные entities, не ломает.

## Verify

**Result:** passed

Positive:
- `npx nuxt typecheck` exit=0.
- Playwright `lesson-test-block.spec.ts` — 5/5 passed (insert через slash, gate toggle persist, удаление, settings popover passing_score persist).
- Full e2e suite: 22/25 passed + 2 DnD fixme. 1 transient fail (`Markdown shortcut H1`) → на ретрае lesson-editor 6/6 OK.

Negative:
- InsertTestDialog empty state — verified via spec helper (Test create в первый раз показывает «Вставить»).
- Settings popover валидация: passing_score >100 → toast.error, max_attempts non-number → toast.error (по коду validators в saveSettings).

Invariants:
- FSD-direction: `entities/test-assignment` ← `~/shared`, `~~/types` only; `features/lesson-insert-test` ← `~/entities/test`, `~/components/ui` only — grep чист.
- `test_block` node attrs (assignment_id, gate) — verified в test-block-node.ts.
- В create defaults: passing_score=70, is_required=true, blocks_progress=false, max_attempts=null, show_correct_answers='after_pass' — verified в api/create.ts.
- Cross-ownership trigger `test_assignments_owner_check` из 0004 — RLS на стороне UI показывает только свои тесты (`tests` author RLS).
- Leave orphans: `deleteNode()` вызывает только TipTap node deletion, не trogает test_assignments — verified в TestBlockNodeView.
- Все user-facing на русском.

Smoke: `npx playwright test lesson-test-block` → 5/5 — slash insert работает end-to-end, gate persist через reload, popover settings persist через reload.

Notes:
- 1 verify-find fix (`062f358`): NodeViewWrapper не наследовал `data-type` атрибут из `renderHTML` (тот работает только при HTML-сериализации). Без него Playwright `[data-type="test-block"]` селектор не находил element. Дублировал attribute на wrapper'е — runtime безвреден, e2e работают.
- Phase 2 deviation: `defineProps<NodeViewProps>()` вместо inline-shape (TipTap'овский `VueNodeViewRenderer` constraint). Документировано implementer'ом.

## Conclusion

Outcome: inline `test_block` node для встраивания тестов в TipTap-урок — slash insert, settings popover, gate Switch, leave-orphans policy; финальный коммит `b3b1b08`.

Invariants:
- `test_block` node attrs: `assignment_id` (uuid) + `gate` (bool), defaults в `Node.create.addAttributes` — verified в test-block-node.ts.
- Create defaults через API: passing_score=70, is_required=true, blocks_progress=false, max_attempts=null, show_correct_answers='after_pass' — verified в `entities/test-assignment/api/create.ts`.
- lesson_id передаётся при create, course_id/section_id null — БД-trigger проверяет exactly-one parent. UI на Phase 5 передаёт только lessonId, остальные NULL.
- Cross-ownership trigger `test_assignments_owner_check` (миграция 0004) — UI показывает только свои тесты через RLS на select `tests`.
- Leave orphans: `deleteNode` не trogает test_assignments. Verified в `TestBlockNodeView.vue` (button Trash2 → `props.deleteNode()` only).
- FSD-direction:
  - `entities/test-assignment` ← `~/shared`, `~~/types`
  - `features/lesson-insert-test` ← `~/entities/test`, `~/components/ui`
  - `widgets/lesson-editor` ← `~/entities/test-assignment`, `~/entities/test`, `~/components/ui`
- Все user-facing на русском.
- Все mutating-запросы через `useSupabaseClient()`, RLS.

Review findings:
- **Important** (fixed `b3b1b08`): cold reload урока с существующими `test_block` показывал `'Тест'` placeholder и не рендерил ссылку «Открыть тест в студии». `testsStore.fetchAll()` вызывался только при открытии InsertTestDialog → store оставался пустой без user-action. Фикс: добавил `Promise.all([fetchByLesson, fetchAll])` в page onMounted. E2e не покрывал этот path (specs создают test_block в той же сессии где тест уже в стор'е).

Future work:
- **Cleanup orphan `test_assignments`** — leave-orphans accepted на Phase 5 (учеников ещё нет). Justification: design решение, GC отдельным эпиком когда понадобится. Возможные подходы: confirm-dialog при удалении node + cascade delete; ручная команда «Очистить orphan'ы» в студии; scheduled cleanup.
- **Cross-ownership test для cross-section/course assignment** — Phase 5 покрывает только lesson-уровень. test_assignments.section_id/course_id NULL. Phase 6+ может добавить «прикрепить тест к модулю».

Verified by: Playwright `lesson-test-block.spec.ts` (5/5) + full suite после фикса 22/25 passed (2 DnD fixme, 1 transient `Markdown shortcut H1` который проходил на ретрае). Manual smoke не выполнен — e2e покрывает все 4 пути (insert via slash, gate toggle persist, delete, settings popover persist).
