# Courses MVP — Phase 7a: inline gate + sidebar status + course completed

**Status:** done
**Branch:** courses-mvp
**Worktree:** none
**Mode:** interactive
**Parent roadmap:** [docs/tasks/courses-mvp.md](./courses-mvp.md) (раздел «Этап 7 — Прогресс и гейтинг»)
**Previous phases:** 1-6a-6b, все done. Финальная фаза MVP.

## Seed (from roadmap)

Phase 7 закрывает MVP. Включает: lesson_progress in_progress, inline gating через `test_block.gate`, auto-complete lesson when все gates passed, module-level gating (`test_assignments.blocks_progress`), sidebar status icons, course completion.

**Что есть из 6b (уже сделано):**
- `entities/lesson-progress` (store + complete API).
- «Завершить урок» кнопка → `lesson_progress.status='completed'`.
- Sidebar показывает CheckCircle для completed.

**Что входит в Phase 7 (per roadmap):**

1. **`in_progress` upsert** при открытии урока — `lesson_progress.status='in_progress'` если ещё `not_started`. (Currently no row is created until «Завершить урок»; sidebar статус показывается только для completed.)
2. **Inline gating** в `LessonViewer`/`ViewerTestBlockNodeView`: блоки `content_json` после `test_block.gate=true` не рендерятся до `test_attempts.percentage >= assignment.passing_score`. После сдачи — раскрываются. Это «убийца Stepik» — Phase 5 заложил атрибут именно для этого.
3. **Auto-complete lesson** if все gates passed (упрощение: не «долистал до конца», а просто «все gates passed»).
4. **Module-level gating** — `test_assignments.section_id = X` + `is_required=true` + `blocks_progress=true` → перед открытием первого урока следующего модуля редирект на этот тест. Требует UI для «прикрепить тест к модулю» (отсутствует — сейчас только lesson-level).
5. **Sidebar status icons**: ⚪ not_started, 🔵 in_progress, ✅ completed, 🔒 locked (от gate в предыдущем модуле).
6. **`course_enrollments.status='completed'`** при завершении всех уроков курса.

**Open questions (для Design):**

- **Split Phase 7?** Scope большой. Возможный split:
  - **7a**: inline gate (test_block.gate) + in_progress upsert + sidebar status icons + course completed.
  - **7b**: module-level gating + UI для attach test to module + locked sidebar.
  - **7c**: max_attempts enforcement (из 6b future work).
- **Inline gate mechanics**: LessonViewer parses `content_json.content[]` linearly, на первом test_block с gate=true проверяет passing test_attempt. Как реализовать в TipTap-NodeView (он рендерит per-block)? Через provide/inject (LessonViewer проходит контекст «после этого test_block гейтить»)? Через computed visibility map в LessonViewer? Через ProseMirror plugin?
- **«Passed» check**: каждая TestInline submit обновляет state. Нужен реактивный store-фид «for this assignment is there a passed attempt?». Создавать `entities/test-attempt` store с byAssignmentId? Или просто запрашивать при mount + при retake?
- **Module-level test UI**: добавить ли в Phase 7 (7b) UI для author'а прикрепить тест к section (не lesson)? Сейчас всё через test_block в уроке, что только lesson-level. Без этого UI module-gating нечем создавать.
- **Course completion criterion**: «все published lessons имеют lesson_progress.status=completed для текущего enrollment». Простой подсчёт. Когда триггерить — после каждого complete(), или server-side trigger? MVP — клиент после complete().
- **Locked sidebar UX**: для locked уроков клик disabled? Toast «Сначала сдай тест X»? Или клик ведёт на тест?
- **Gate UX в LessonViewer**: что показывать вместо скрытого контента? «🔒 Контент доступен после сдачи теста» placeholder? Или ничего — просто обрезаем?
- **«Уже сдан»** vs **«можно ретраить»**: после успешного attempt — `passed=true` навсегда (даже если потом ретрай и provall) или каждый последний attempt? Roadmap говорит «есть успешная попытка» — first-pass-wins.

**Что НЕ входит (out of scope MVP):**
- Pricing / subscriptions (отложен).
- Сертификаты по завершению курса.
- Author analytics (отдельная задача).
- Catalog page (отдельная задача).

**Ссылки на источники:**
- `app/supabase/migrations/0004_courses.sql` — `lesson_progress`, `test_assignments.blocks_progress`, `course_enrollments.status`.
- `app/app/widgets/lesson-viewer/ui/{LessonViewer,ViewerTestBlockNodeView,InlineTestTaking}.vue` — текущая viewer-логика.
- `app/app/widgets/lesson-editor/model/test-block-node-base.ts` (entities/test-assignment) — `gate` атрибут.
- `app/app/entities/lesson-progress/index.ts` (6b) — `complete()` + `isCompleted()`.
- `app/app/entities/test-attempt/api/start.ts` — `startReal` (real-mode attempts).

## Design

### Purpose
Закрыть headline-фичу gated content («Stepik-killer»): test_block с `gate=true` блокирует весь контент урока ниже до сдачи теста; добавить минимальный progress UX (in_progress upsert + sidebar status icons + auto-complete lesson when all gates passed) и финальный шаг — отметить курс как `completed` когда ученик прошёл все опубликованные уроки.

### Chosen approach

**1. Inline gate в LessonViewer — гибрид ProseMirror-state + императивный DOM toggle.**
- LessonViewer на mount запрашивает «passed assignments» через новый API (см. ниже).
- `editor.state.doc.forEach((node, offset, index) => ...)` — walks top-level узлов. Находит первый `node.type.name === 'test_block' && node.attrs.gate === true && !passedSet.has(node.attrs.assignment_id)` → запоминает его `index`.
- Императивно: `editor.view.dom.children[i]` для `i > lockedIndex` получает класс `tiptap-gated-hidden` (`display: none`). Сам locked test_block остаётся видим.
- После locked test_block (между ним и hidden-блоками) вставляется placeholder `<div class="tiptap-gate-placeholder">🔒 Завершите тест выше, чтобы открыть остальной контент урока</div>` через `editor.view.dom.insertBefore(placeholder, nextSibling)`.
- Watch на passedSet (Pinia store) — при изменении re-run компьютейшна. Когда gate проходится → класс снимается, placeholder убирается.
- Если в уроке нет gated блоков — никаких манипуляций, content рендерится как сейчас.

**2. Passed-set store (extend `entities/test-attempt`).**
- Новый файл `app/app/entities/test-attempt/api/fetch-passed-by-assignments.ts`: `fetchPassedByAssignments({ assignmentIds, enrollmentId, passingScoreByAssignmentId }): Promise<Set<string>>`. Запрашивает `test_attempts where assignment_id in [...] and enrollment_id = X and percentage is not null`, join с assignment.passing_score на клиенте, возвращает Set passed assignment_ids. `is_passed` колонку игнорируем (всегда null — известный design Phase 6a).
- Store-расширение `useAttemptPassedStore` (или extend существующий test-attempt store): `passedByEnrollment: Ref<Record<enrollmentId, Set<assignmentId>>>`. Методы `fetchPassed(...)`, `markPassed(enrollmentId, assignmentId)` (для optimistic update после submit), `isPassed(enrollmentId, assignmentId): boolean`.
- `ViewerTestBlockNodeView.onSubmit` после `fetchAttemptForResults` в real-mode: если `resultPercent >= passing_score` → `passedStore.markPassed(enrollmentId, assignment.id)`. Реактивно → LessonViewer перепроверяет gate state → DOM toggle.

**3. `lesson_progress.in_progress` upsert при открытии урока.**
- `pages/learn/[courseId]/[lessonId].vue` на mount: после fetch `lessonProgressStore.fetchByEnrollment`, если для `(enrollment.id, lessonId)` нет записи ИЛИ есть с status='not_started' → `upsert({ status: 'in_progress', started_at: now() })`. Новый API `app/app/entities/lesson-progress/api/start-lesson.ts` → `startLesson({ enrollmentId, lessonId })`.
- Если запись уже `in_progress` или `completed` — no-op (не перезаписываем).

**4. Auto-complete lesson when all gates passed.**
- LessonViewer emit'ит `update:gateState` { hasGates: bool, allPassed: bool } при изменении состояния. Page-component watch'ит: если `hasGates && allPassed && !isCompleted` → автоматически `lessonProgressStore.complete({ enrollmentId, lessonId })`.
- Lesson без gates → кнопка «Завершить урок» как сейчас (Phase 6b behaviour).
- Безопасно: `complete()` использует upsert onConflict — повторный вызов no-op.

**5. Sidebar status icons.**
- `pages/learn/[courseId]/[lessonId].vue` sidebar: для каждого `lesson` в section'е — иконка по `lessonProgressStore.statusFor(enrollment.id, lesson.id)`:
  - `not_started` (нет записи) → no icon (default).
  - `in_progress` → `<Circle class="size-4 text-blue-500" />` (lucide outline).
  - `completed` → `<CheckCircle class="size-4 text-green-500" />` (уже есть из Phase 6b).
- `useLessonProgressStore` расширяется методом `statusFor(enrollmentId, lessonId): LessonProgressStatus | null` (null = not_started default).

**6. Course completion.**
- Page-component после успешного `lessonProgressStore.complete()` делает client-side check: все published lesson'ы текущего курса (уже loaded в page state) имеют `statusFor(enrollment.id, lesson.id) === 'completed'`. Если да → `enrollmentsStore.setStatus(enrollment.id, 'completed')` + toast «Курс пройден! 🎉».
- Новый API `app/app/entities/course-enrollment/api/set-status.ts`: `setEnrollmentStatus(enrollmentId, status)` + `.eq('user_id', auth.uid())` defense-in-depth (см. 6b review fix pattern).

**7. FSD-direction (без новых нарушений).**
- `entities/test-attempt/api/fetch-passed-by-assignments.ts` + store extension — same slice.
- `entities/lesson-progress/api/start-lesson.ts` — same slice.
- `entities/course-enrollment/api/set-status.ts` — same slice.
- `widgets/lesson-viewer/ui/LessonViewer.vue` — extend with gate logic + emit gate state.
- `widgets/lesson-viewer/ui/ViewerTestBlockNodeView.vue` — extend with passedStore.markPassed call on real-mode submit.
- `pages/learn/[courseId]/[lessonId].vue` — extend with startLesson on mount, auto-complete watcher, course-completed check, sidebar status icons.

### Tradeoffs that settled it
- **ProseMirror walk + DOM toggle vs CSS-only sibling selectors**: TipTap не маркирует top-level узлы стабильным data-attribute → CSS `.locked ~ *` нечем триггерить без custom plugin. Императивный DOM проще + reactive через watch.
- **Computed visibility per-node vs walk + apply**: per-node в Vue компоненте невозможен — paragraph/heading не имеют NodeView. Walk + apply — единственный путь.
- **Passed-set store extension vs new entity**: extend `entities/test-attempt` — passed-state логически relates to attempts; новая entity избыточна (YAGNI).
- **Auto-complete on all-gates-passed vs sticky button**: roadmap явно предлагает упрощение — auto. Меньше UI, чище UX.
- **Course completion client vs trigger**: client после `complete()` — нет сетевой задержки, нет server-trigger maintenance. Cost: race-conditions при одновременных complete'ах в разных вкладках — игнорируем (MVP single-tab assumption).

### Unknowns / risks
- **DOM ⟷ ProseMirror-state index 1:1 mapping**: проверить на mount, скорее всего true для top-level (TipTap не оборачивает). Если нет — fallback: `data-pos` attribute через ProseMirror Decoration. Verify в Plan first phase.
- **Re-mount при смене урока**: page-component re-fetches passedStore для нового lesson'а; gate state очищается через `:key="lesson.id"` на LessonViewer.
- **Placeholder removal при unmount**: cleanup в `onBeforeUnmount` LessonViewer — найти и удалить вставленный placeholder div до `editor.destroy()`.
- **Sidebar auto-update**: после `complete()` в текущем уроке → `lessonProgressStore` реактивно → sidebar icons перерисовываются.
- **Course-completion после navigation**: если ученик переходит на новый урок и сдаёт «последний» — page переехала, complete'ит lesson_progress, проверка курса пройдена → toast. Page всё ещё на текущем lesson'е, не делаем redirect.

### Backwards-compat risks
- **Existing content_json с `gate=true`** — Phase 5 заложил атрибут, никто визуально не использовал. Если у автора уже есть test_block с gate=true → внезапно начнёт работать как лок. Это **intended unlock**, не bug. Author может toggle gate Switch обратно в редакторе. Документируем в Conclusion.
- **InlineTestTaking submit behavior** — добавляем `passedStore.markPassed()` после real-mode submit. Preview-mode НЕ затрагивается. Phase 6a preview остаётся неизменным.
- **`lesson_progress` rows с status='not_started'** — новые insert'ы появятся через `startLesson` upsert. Sidebar статус-карта обрабатывает null как not_started.
- **`pages/learn/[courseId]/[lessonId].vue`** — добавляются upsert on mount, auto-complete watch, sidebar icons. Manual «Завершить урок» button продолжает работать для lessons без gates.
- **`useLessonProgressStore`** — methods `complete`/`isCompleted` сохраняются; добавляется `statusFor` accessor.

TDD: no (reason: UI-heavy + DOM manipulation в TipTap-context, лучше покрыть Playwright e2e. Phase 7a e2e добавит специальный gating-сценарий.)

### Invariants
- **Gate видимость** определяется по `test_attempts` текущего enrollment'а: passed = `EXISTS attempt where assignment_id = X AND enrollment_id = E AND percentage >= assignment.passing_score`. Preview-attempts (NULL FKs) не учитываются.
- **Passed = once passed, always passed**: если ученик когда-либо сдал успешно, gate раскрыт навсегда. Последующие failed-ретраи не закрывают.
- **In_progress upsert не перезаписывает completed**: idempotent — once completed, stays completed.
- **Auto-complete не срабатывает в уроке без gates**: только manual «Завершить урок» button.
- **Course `completed`** устанавливается только клиентом после успешного `complete()` на последнем непройденном уроке. Никогда не downgrade'ится автоматически.
- **`editable: false`** Editor сохраняется (Phase 6a I6).
- **Sidebar пишет только лесон-прогресс владельца enrollment'а** — `statusFor(enrollment.id, ...)`, RLS блокирует чужие.

### Principles
- Reuse over rewrite — extend existing stores (`test-attempt`, `lesson-progress`, `course-enrollment`); не плодим entities.
- DOM-imperative для не-NodeView блоков — единственный реалистичный путь в TipTap-context, инкапсулирован в LessonViewer.
- Reactive store → DOM ops — store-source-of-truth, императив-side-effect через watch.
- Auto over manual where unambiguous — auto-complete при all-gates-passed; не дублируем manual button.
- Server-side trust through RLS — passed-set fetch полагается на RLS test_attempts.

## Plan

Approach: новый data-слой (passed-store + startLesson + setEnrollmentStatus) → optimistic markPassed после real-mode submit в ViewerTestBlockNodeView → DOM-walk gate logic в LessonViewer с reactive watcher → page integrates (startLesson on mount, auto-complete watcher, course-completed check, sidebar status icons) → Playwright e2e.

### Phase 1 — Data layer (passed-store + startLesson + setEnrollmentStatus + statusFor)

- **1.1** `app/app/entities/test-attempt/api/fetch-passed-by-assignments.ts` (create)
  - `fetchPassedByAssignments(args: { assignmentIds: string[]; enrollmentId: string; passingScoreById: Record<string, number> }): Promise<Set<string>>`.
  - Query: `client.from('test_attempts').select('assignment_id, percentage').in('assignment_id', assignmentIds).eq('enrollment_id', enrollmentId).not('percentage', 'is', null)`. Client-side filter: `attempt.percentage >= passingScoreById[attempt.assignment_id]` → Set.
  - Empty `assignmentIds` → return empty Set (skip query).
  - Invariant: passed = any past attempt with percentage ≥ passing_score.

- **1.2** `app/app/entities/test-attempt/model/passed-store.ts` (create)
  - `useAttemptPassedStore` Pinia composition store.
  - State: `passedByEnrollment: Ref<Record<string, Set<string>>>` (enrollmentId → Set<assignmentId>).
  - Methods:
    - `fetchPassed(args: { enrollmentId: string; assignmentIds: string[]; passingScoreById: Record<string, number> }): Promise<void>` — calls API, populates Set under enrollmentId key.
    - `markPassed(enrollmentId: string, assignmentId: string): void` — optimistic add.
    - `isPassed(enrollmentId: string, assignmentId: string): boolean` — accessor.

- **1.3** `app/app/entities/test-attempt/index.ts` (modify)
  - Re-export `useAttemptPassedStore`, `fetchPassedByAssignments`.

- **1.4** `app/app/entities/lesson-progress/api/start-lesson.ts` (create)
  - `startLesson(args: { enrollmentId: string; lessonId: string }): Promise<LessonProgress | null>`.
  - Logic: query existing row by `(enrollment_id, lesson_id)`. If exists with status ≠ 'not_started' → return null (no-op). Else upsert `{ status: 'in_progress', started_at: new Date().toISOString() }` onConflict `'enrollment_id,lesson_id'` (existing unique 0004).
  - Invariant: idempotent — once completed, stays completed.

- **1.5** `app/app/entities/lesson-progress/model/store.ts` (modify)
  - Add `async startLesson(args): Promise<void>` — calls API, on non-null row updates `byEnrollment[enrollmentId]` map (replace existing or push).
  - Add `statusFor(enrollmentId: string, lessonId: string): LessonProgressStatus | null` accessor — null = not_started default.
  - Existing `complete()`/`isCompleted()` unchanged.

- **1.6** `app/app/entities/lesson-progress/index.ts` (modify)
  - Re-export new API/method (store already re-exported).

- **1.7** `app/app/entities/course-enrollment/api/set-status.ts` (create)
  - `setEnrollmentStatus(args: { enrollmentId: string; userId: string; status: EnrollmentStatus }): Promise<CourseEnrollment>`.
  - `update({ status, completed_at: status === 'completed' ? now() : null }).eq('id', enrollmentId).eq('user_id', userId).select().single()`. Defense-in-depth: `user_id = auth.uid()` filter (6b review pattern).

- **1.8** `app/app/entities/course-enrollment/model/store.ts` (modify)
  - Add `setStatus(enrollmentId, status): Promise<void>` — calls API, updates `byCourse[courseId]` map.

- **1.9** `app/app/entities/course-enrollment/index.ts` (modify)
  - Re-export `setEnrollmentStatus`.

- Commit: `feat(courses): passed-store + start-lesson + set-enrollment-status APIs`

Snippet (1.1 — passing-score join client-side):
```ts
const { data, error } = await client
  .from('test_attempts')
  .select('assignment_id, percentage')
  .in('assignment_id', args.assignmentIds)
  .eq('enrollment_id', args.enrollmentId)
  .not('percentage', 'is', null)
if (error) throw error
const passed = new Set<string>()
for (const row of data ?? []) {
  if (row.assignment_id && row.percentage !== null) {
    const need = args.passingScoreById[row.assignment_id]
    if (need !== undefined && row.percentage >= need) passed.add(row.assignment_id)
  }
}
return passed
```

### Phase 2 — ViewerTestBlockNodeView: markPassed после real-mode submit

- **2.1** `app/app/widgets/lesson-viewer/ui/ViewerTestBlockNodeView.vue` (modify)
  - Импорт `useAttemptPassedStore`.
  - В `onSubmit` после `fetchAttemptForResults` и установки `resultPercent`: если `mode.value === 'real' && enrollmentId.value && assignment.value && resultPercent.value !== null && resultPercent.value >= assignment.value.passing_score` → `passedStore.markPassed(enrollmentId.value, assignment.value.id)`.
  - Preview-mode НЕ затрагивается.
  - Invariant: real-mode gate updates only.

- Commit: `feat(courses): mark passed in viewer test block after real submit`

### Phase 3 — LessonViewer gate logic (DOM walk + placeholder)

- **3.1** `app/app/widgets/lesson-viewer/ui/LessonViewer.vue` (modify)
  - Imports: `watch`, `nextTick`, `useAttemptPassedStore`.
  - State: `placeholderEl: HTMLDivElement | null = null` (mutable ref via outer closure or `shallowRef`).
  - Emit: `defineEmits<{ 'update:gateState': [state: { hasGates: boolean; allPassed: boolean }] }>()`.
  - New function `applyGates()`:
    - Если `!editor.value || mode.value !== 'real' || !enrollmentId.value` → emit `{hasGates: false, allPassed: true}` и return (preview/no-context — без gating).
    - Walk `editor.value.state.doc.forEach((node, _offset, index) => ...)` собирая список gated test_block'ов (`type.name === 'test_block' && attrs.gate === true`).
    - Если список пуст → emit `{hasGates: false, allPassed: true}`. Снять класс `tiptap-gated-hidden` со всех children, удалить placeholder. Return.
    - Для каждого gated test_block в порядке: passed = `passedStore.isPassed(enrollmentId.value, attrs.assignment_id)`. Первый НЕ-passed — `lockedIndex`.
    - Если все passed → emit `{hasGates: true, allPassed: true}`. Снять класс со всех children, удалить placeholder.
    - Иначе emit `{hasGates: true, allPassed: false}`. Снять класс со всех children (reset), затем `for i in (lockedIndex+1 .. children.length-1)` → `dom.children[i].classList.add('tiptap-gated-hidden')`. Вставить placeholder сразу после `dom.children[lockedIndex]`.
  - Trigger `applyGates`: после `initEditor` (через nextTick), при `watch(() => passedStore.passedByEnrollment[enrollmentId.value], applyGates, { deep: true })`, при `watch(() => mode.value, applyGates)`, при изменении `enrollmentId`.
  - Cleanup `onBeforeUnmount`: remove placeholder, snять все `tiptap-gated-hidden` (на случай если editor пере-используется — safety).
  - Invariants: I editable false (existing, не трогаем), I gate visibility by passed-set only, I once-passed-always.

- **3.2** `app/assets/css/tiptap-content.css` (modify)
  - Добавить два правила:
    - `.tiptap-content :deep(.ProseMirror > .tiptap-gated-hidden) { display: none }`
    - `.tiptap-content :deep(.ProseMirror > .tiptap-gate-placeholder) { display: flex; align-items: center; gap: 0.5rem; padding: 1rem; margin: 0.75rem 0; border-radius: 0.5rem; background-color: hsl(var(--muted)); color: hsl(var(--muted-foreground)); font-size: 0.875rem; }`
  - Применяется shared CSS — преимущественно для viewer; в editor это ничего не ломает (нет таких классов в editor).

- **3.3** Snippet — placeholder создание (3.1):
```ts
function createPlaceholder(): HTMLDivElement {
  const el = document.createElement('div')
  el.className = 'tiptap-gate-placeholder'
  el.contentEditable = 'false'
  el.dataset.gatePlaceholder = '1'
  el.textContent = '🔒 Завершите тест выше, чтобы открыть остальной контент урока'
  return el
}
```

- Commit: `feat(courses): inline gate (test_block.gate) in LessonViewer`

### Phase 4 — Page integration (startLesson + auto-complete + course-completed + sidebar icons)

- **4.1** `app/app/pages/learn/[courseId]/[lessonId].vue` (modify)
  - Imports: `Circle` from lucide, `useAttemptPassedStore`, `setEnrollmentStatus` (через store).
  - State: `gateState: Ref<{hasGates: boolean; allPassed: boolean}>` (initial `{hasGates: false, allPassed: true}`).
  - On mount (после parallel `Promise.all`):
    - `await lessonProgressStore.startLesson({ enrollmentId: enrollment.value!.id, lessonId: currentLesson.value!.id })` — sidebar status сразу обновится до in_progress.
    - Compute assignment list for current lesson, build `passingScoreById` map.
    - `await passedStore.fetchPassed({ enrollmentId, assignmentIds, passingScoreById })`.
  - При смене `lessonId` (existing watcher): после re-fetch test_assignments → также re-fetch passedStore + startLesson для нового урока.
  - `<LessonViewer ... @update:gate-state="onGateState" />` — handler сохраняет в `gateState`.
  - Watch `gateState`: если `hasGates && allPassed && !lessonProgressStore.isCompleted(enrollment.id, currentLesson.id)` → `await lessonProgressStore.complete({...})` → check course completion (см. ниже).
  - Footer кнопка «Завершить урок»: показывается только если `!gateState.hasGates`. (Lesson с gates → auto-complete.) Текущий disabled-state когда completed остаётся.
  - После любого successful `complete()`: проверка course completion — `allCompleted = sections.value.every(s => lessonsBySection(s.id).filter(l => l.is_published).every(l => lessonProgressStore.statusFor(enrollment.id, l.id) === 'completed'))`. Если true и `enrollment.status !== 'completed'` → `await enrollmentsStore.setStatus(enrollment.id, 'completed')` + toast 'Курс пройден! 🎉'.
  - Sidebar lesson loop: добавить status icon — переключатель `statusFor(enrollment.id, lesson.id)`: completed → existing CheckCircle, in_progress → `<Circle class="size-4 text-blue-500" />`, null/'not_started' → no icon.
  - Invariants: I in_progress upsert idempotent (1.4 enforces), I auto-complete only with gates (gateState.hasGates check), I course completion forward-only (skip if already completed), I sidebar own enrollment (statusFor takes enrollment.id).

- Commit: `feat(courses): page integrates gating (start-lesson + auto-complete + course-completed + sidebar status)`

### Phase 5 — Playwright e2e

- **5.1** `app/tests/e2e/courses-gating.spec.ts` (create)
  - Setup pattern: copy from `courses-student.spec.ts` setupStudentFixture (course + section + 2 lessons + test in lesson 1 + publish course/lessons + author slug). Расширить: добавить второй test в lesson 1 без gate, и **включить gate=true** на первом test_block (через прямой supabase update на content_json — или через UI: открыть редактор lesson 1, кликнуть gate Switch на test card → wait autosave → close).
  - Specs:
    - **Spec 1 — gated content hidden until passed**: enrolled student opens lesson 1 → content_json contains paragraph + gated test_block + paragraph + ungated test_block. Assert: первый параграф видим, gated test_block видим, placeholder «🔒 Завершите тест выше» видим, второй параграф **скрыт** (display:none), второй test_block скрыт.
    - **Spec 2 — gate raises content after submit**: click «Начать тест», answer → submit → result inline. После submit: placeholder исчезает, второй параграф видим, второй test_block видим.
    - **Spec 3 — auto-complete lesson with gates**: continuation Spec 2 — после прохождения единственного gate → lesson_progress.completed (можно проверить через sidebar CheckCircle или disable footer button). Button «Завершить урок» **не показан** для lesson с gates.
    - **Spec 4 — lesson without gates uses manual button** (regression Phase 6b): lesson 2 (no gates) → button «Завершить урок» показан, клик → completed.
    - **Spec 5 — in_progress sidebar icon**: открыть lesson 1 → sidebar показывает blue Circle icon (in_progress) до того как ученик что-то сделал (auto-upsert on mount).
    - **Spec 6 — course completion**: complete both lessons → toast «Курс пройден! 🎉», `course_enrollments.status='completed'` (verify via store или просто toast presence).
  - Cleanup: rely on test DB.

- Commit: `test(courses): gating + progress + course completion e2e (Phase 7a)`

### Test strategy

E2e через Playwright (`courses-gating.spec.ts`). Coverage 6 поведений. Unit-тесты не нужны: API — thin layer; LessonViewer DOM-walk — best tested через DOM-assertion в playwright (видимость, presence/absence placeholder). Гипотетический unit-тест на DOM-walk требовал бы JSDOM + полный ProseMirror mock — overkill.

### Order & dependencies

Sequential. P1 (data) → P2 (markPassed) → P3 (LessonViewer gate logic) → P4 (page integration) → P5 (e2e). Кросс-фазные импорты: P2-P4 импортируют из P1; P3 импортирует passedStore из P1.

### Open questions / risks / rollback

- **Risk — DOM↔ProseMirror state index mismatch**: проверить в P3 first run (тест с editable: false viewer — TipTap не оборачивает top-level узлы в дополнительные wrapper'ы). Если mismatch — fallback на `ProseMirror Decoration` plugin с data-pos. Plan предполагает 1:1; verify в execute и report deviation если не так.

- **Risk — `:key="lesson.id"` на LessonViewer уже стоит?** Verify в P4 — если нет, добавить, иначе при смене урока gate state может протечь.

- **Risk — placeholder cleanup в TipTap**: при `editor.destroy()` DOM выкидывается весь — наш placeholder уйдёт с ним. Но при HMR / re-mount LessonViewer (без destroy) — нужно вручную убрать. P3 `onBeforeUnmount` cleanup это покрывает.

- **Risk — race: ученик быстро кликает «Начать тест» дважды**: не критично — startReal создаёт два attempt'а, второй имеет тот же enrollment_id, attempt_number инкрементируется. Существующее поведение. Phase 7a не меняет.

- **Risk — author opens lesson with gate=true в preview-режиме**: ViewerTestBlockNodeView не markPassed'ит (mode='preview' check); LessonViewer's `applyGates` тоже skip'ит при `mode !== 'real'` (per P3.1). Preview всегда показывает весь контент. Author видит «как будет выглядеть» БЕЗ gating. Это OK (author preview = "see structure", not "simulate student lock"). Документируем в Conclusion.

- **Risk — Existing content_json с gate=true** (Phase 5 заложил атрибут, но фича не работала): now intentionally activates. Author может toggle gate=false в редакторе. Документируем в Conclusion.

- **Rollback**: per-commit. P1 (data) revert безопасен — никаких schema changes. P3 (LessonViewer DOM ops) — revert восстановит pre-gate viewer. P4 — revert восстановит pre-auto-complete page.

### Backwards-compat (restated)

- **`gate=true` activation**: Design risk. Phase 3+4 unlock. Existing уроки авторов с gate=true начнут блокировать студентов. Mitigation: автор может toggle gate в редакторе.
- **`statusFor` add**: additive store method, не ломает existing `isCompleted`/`complete`.
- **Auto-complete vs button**: page hides button когда `gateState.hasGates`. Existing уроки без gates → button продолжает работать (Phase 6b regression test в Spec 4).
- **Preview unchanged**: P3 explicit `mode !== 'real'` short-circuit; Phase 6a preview specs должны остаться 6/6 после P3.

## Verify

**Result:** passed

Positive:
- Gated content скрыт до сдачи теста (e2e Spec 1) + раскрывается после passing (Spec 2).
- Auto-complete lesson when all gates passed (Spec 3) — button «Завершить урок» не показана для уроков с gates.
- Lesson без gates продолжает использовать manual button (Spec 4 regression OK).
- Sidebar показывает Circle icon для in_progress, CheckCircle для completed (Spec 5).
- Course completion → toast «Курс пройден! 🎉» (Spec 6).
- LessonViewer `mode='preview'` short-circuits applyGates → Phase 6a preview spec'ы 5/5 OK.
- `markPassed` вызывается только в real-mode → Phase 6b real-mode submit спецы OK.

Negative:
- Editor `INSERT...RETURNING` не зависает — `enrolled_test_ids()` SECURITY DEFINER (from Phase 6b `ca73cc3`).
- `startLesson` upsert не downgrade'ит completed → idempotent.
- `setEnrollmentStatus` API имеет `.eq('user_id', userId)` defense-in-depth.

Invariants:
- **gate visibility = test_attempts only**: `fetchPassedByAssignments` filters by `enrollment_id` + `percentage >= passing_score`, ignores preview-attempts (NULL FKs).
- **passed once-always**: `fetchPassedByAssignments` возвращает ANY past passing attempt → Set; `markPassed` лишь добавляет, не удаляет.
- **in_progress idempotent**: `startLesson` API проверяет существующий row, no-op'ит если status ≠ 'not_started'.
- **auto-complete only with gates**: watcher проверяет `gateState.hasGates`; lessons без gates → manual button показана.
- **course completion forward-only**: early-exit `if (enrollment.status === 'completed') return` в checkCourseCompletion.
- **LessonViewer editable: false**: preserved.
- **sidebar own enrollment only**: `statusFor(enrollment.id, ...)` — RLS enforces.

Smoke: full Playwright `--workers=3` → 39/2 fixme/1 flake (test-editor dialog close, pre-existing; passes on re-run). Own gating spec 7/7 в isolation.

Notes:
- DB pollution from accumulated e2e runs (715 courses → 1 после cleanup) активировала `enrolled_test_ids()` statement timeout на тестах создания. Cleanup восстановил зелёное состояние. Production-impact none — pollution это test-hygiene issue. Long-term mitigation: add cleanup script или dedicated test DB.
- `started_at` колонка отсутствует в `lesson_progress` schema (есть `last_activity_at`); plan ошибочно её упоминал — implementer correctly omitted.

Commits: `aa6549d`, `7c9b896`, `ea4abe4`, `b45eecf`, `789dc3c`.

## Conclusion

Outcome: headline inline-gate работает (test_block.gate=true скрывает контент урока ниже до сдачи теста) + lesson `in_progress` upsert + sidebar status icons + auto-complete + course `completed` toast; финальный коммит `789dc3c`.

Invariants:
- **gate visibility = test_attempts only** — `fetchPassedByAssignments` фильтрует `eq('enrollment_id', ...)` + `.not('percentage', 'is', null)`, preview-attempts (NULL FKs) исключены.
- **passed once-always** — `fetchPassedByAssignments` без date filter; `markPassed` лишь добавляет; refetch re-checks DB.
- **in_progress idempotent** — `start-lesson.ts:20` guard `if (existing && existing.status !== 'not_started') return null`.
- **auto-complete only with gates** — gateState watcher guard `if (!s.hasGates || ...) return`; manual button visible only when `!gateState.hasGates`.
- **course completion forward-only** — `checkCourseCompletion` early-exit `if (enr.status === 'completed') return`.
- **`editable: false`** preserved в LessonViewer.
- **sidebar own enrollment only** — `statusFor(enrollment.id, ...)`, RLS enforces.

Deviations from plan:
- Plan mentioned `started_at` column on lesson_progress, но schema 0004 имеет только `last_activity_at`. Implementer correctly omitted поле (no insert error). DB schema authoritative.
- Phase 4 implementer добавил `playwright.config.ts` (long-untracked file) + `requireUserId()` consistency-fix в 4 файлах (tests/test-folder stores, test-attempt API). Bonus cleanup в рамках Phase 4 execute; не нарушает scope.

Future work:
- **Phase 7b — module-level gates**: `test_assignments.blocks_progress` enforcement + UI «прикрепить тест к модулю» + locked sidebar state. Roadmap-deferred (Design split decision).
- **Phase 7c — max_attempts enforcement**: existing `assignment.max_attempts` игнорируется в real-mode startReal. Mini-feature deferred.
- **Test infrastructure — DB pollution mitigation**: e2e fixtures накапливают данные → `enrolled_test_ids()` slowdown → statement timeouts. Justification: discovered during verify; не code-bug, а test-hygiene. Mitigation candidates: cleanup script for E2E_EMAIL user data, dedicated test DB, or `beforeAll` truncate. Manual cleanup решает на now.

Verified by: own gating spec 7/7 в isolation; full Playwright `--workers=3` после DB cleanup 39/2 fixme/1 flake (test-editor dialog timing, pre-existing, passes on re-run); independent reviewer confirmed all invariants hold + no findings ≥80 confidence.
