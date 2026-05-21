# Courses MVP — Phase 4: TipTap-редактор урока

**Status:** done
**Branch:** courses-mvp
**Worktree:** none
**Mode:** interactive
**Parent roadmap:** [docs/tasks/courses-mvp.md](./courses-mvp.md)
**Previous phases:** Phase 1 (schema) → Phase 2 (CRUD курсов) → Phase 3 (модули + уроки + DnD), все done.

## Seed (from roadmap)

Phase 4 из 7. Цель — заменить stub-страницу `/studio/courses/[id]/lessons/[lessonId]/edit` на полноценный TipTap-редактор с текстовыми блоками. Slash-меню для типов блоков. Авто-сохранение `lessons.content_json`. Toggle `is_published`. Без test_block (Phase 5).

**Что входит:**

- Зависимости: `@tiptap/vue-3`, `@tiptap/starter-kit`, `@tiptap/extension-placeholder`, `@tiptap/extension-image`, `@tiptap/extension-code-block-lowlight`, `lowlight`.
- `widgets/lesson-editor/LessonEditor.vue` — обёртка над `<EditorContent>` с панелью форматирования (или inline toolbar).
- `features/lesson-slash-menu/SlashMenu.vue` — слэш-меню с типами блоков: `paragraph`, `heading 1-3`, `code`, `image` (через storage bucket `lesson-images`), `bullet list`, `numbered list`.
- Автосохранение `content_json` с дебаунсом ~1s через store action.
- Замена `pages/studio/courses/[id]/lessons/[lessonId]/edit.vue` со stub на полный редактор: header (название урока + breadcrumb), editor body, кнопка «Опубликовать урок» (toggle `is_published`).
- E2E spec `tests/e2e/lesson-editor.spec.ts` — открыть урок, набрать H1 + параграф + code-блок, проверить persist после reload, toggle is_published.

**Что НЕ входит** (Phase 5+):
- TipTap custom node `test_block` (Phase 5).
- Slash-меню пункт «Вставить тест» (Phase 5).
- Видео-блок (YouTube/Vimeo embed) — отложен.
- Прохождение учеником, `lesson_progress` (Phase 6-7).
- Editing slug урока — на этой странице не предусмотрено (slug меняется отдельно потом или через rename, который сейчас оставляет slug).

**Ссылки на источники:**
- `schema.dbml` + миграция `0004_courses.sql` — `lessons.content_json jsonb`, `lessons.is_published boolean default false`. Storage bucket `lesson-images` уже создан.
- `docs/tasks/courses-mvp.md` — этап 4, полное описание.
- TipTap docs (v2) для Vue 3: https://tiptap.dev/docs/editor/installation/vue3
- `app/app/entities/lesson/model/store.ts` — нужно дополнить action для `updateContent(id, content_json)` и `togglePublish(id, isPublished)`.
- `app/app/pages/studio/courses/[id]/lessons/[lessonId]/edit.vue` — текущий stub, заменяется.

## Design

### Scope

Замена stub-страницы `/studio/courses/[id]/lessons/[lessonId]/edit` на TipTap WYSIWYG-редактор с базовыми текстовыми блоками. Slash-меню для типов блоков. Bubble-menu для inline-форматирования. Autosave `content_json` с дебаунсом. Toggle `is_published`. Без test_block (Phase 5).

### Зависимости (новые)

- `@tiptap/vue-3` — Vue 3 bindings
- `@tiptap/starter-kit` — paragraph, heading, bold, italic, code (inline), strike, bullet/ordered list, code block (без syntax highlight), blockquote, history (undo/redo), keyboard shortcuts
- `@tiptap/extension-placeholder` — placeholder когда документ пустой
- `@tiptap/extension-image` — `<img>` node
- `@tiptap/suggestion` + custom suggestion plugin — слэш-меню

**Отказался от:** `@tiptap/extension-code-block-lowlight` + `lowlight` — syntax highlight это +200KB зависимостей за фичу которую можно отложить. StarterKit даёт обычный `<pre><code>` блок, этого достаточно для MVP.

### FSD структура

```
widgets/lesson-editor/
├── ui/
│   ├── LessonEditor.vue        # обёртка: <EditorContent> + BubbleMenu + SlashMenu + autosave hook
│   ├── BubbleToolbar.vue       # всплывающий toolbar при selection: bold/italic/code/strike
│   └── SlashMenu.vue           # список типов блоков, controlled через TipTap suggestion plugin
├── model/
│   ├── use-lesson-editor.ts    # createEditor с extensions, autosave debounce, init from content_json
│   ├── slash-suggestion.ts     # config для @tiptap/suggestion (char='/', items, command callbacks)
│   └── image-upload.ts         # handle upload в lesson-images bucket, returns URL
└── index.ts                    # barrel

entities/lesson/api/update-content.ts   # новый: updateLessonContent(id, content_json)
entities/lesson/api/toggle-publish.ts   # новый: toggleLessonPublish(id, isPublished)

# modify:
entities/lesson/model/store.ts          # добавить actions updateContent + togglePublish
entities/lesson/index.ts                # экспорт новых типов если нужно

pages/studio/courses/[id]/lessons/[lessonId]/edit.vue   # replace stub целиком
```

### Ключевые решения

1. **JSON storage, не HTML.** TipTap сериализуется в оба формата; `lessons.content_json jsonb` уже зафиксирован в схеме. JSON lossless и легче парсить программно (важно для Phase 5: test_block будет custom node — JSON это сразу видит).
2. **Autosave с дебаунсом 1.5s + flush на unmount/beforeunload.** Дебаунс через простой `setTimeout` / `clearTimeout` pattern (не VueUse useDebounceFn — у него своя реактивность которая ломается с TipTap onUpdate). `onBeforeUnmount` + `window.addEventListener('beforeunload')` форсят flush. UI-индикатор «Сохранение...» / «Сохранено» в header.
3. **Slash-меню через `@tiptap/suggestion`.** Trigger `/`, рендерится floating list с типами блоков. Стрелки + Enter для навигации, Esc закрывает. Команды через TipTap commands API (`editor.chain().focus().setHeading({level: 1}).run()`).
4. **Bubble menu для inline-форматирования.** Bold / Italic / Inline-code / Strikethrough. Появляется при выделении текста. Чистый Notion-стиль (без верхнего sticky toolbar).
5. **Slash-меню типы блоков:** `Параграф`, `Заголовок 1/2/3`, `Список` (bullet), `Нумерованный список`, `Цитата`, `Блок кода`, `Картинка` (открывает file picker → upload в lesson-images). Без видео и без таблиц — отложено.
6. **Image upload — handler:** при выборе «Картинка» в slash-меню → программно создаётся `<input type="file" accept="image/*">` → on file → `supabase.storage.from('lesson-images').upload('${authUid}/${nanoid()}.${ext}', file)` → public URL + `?v=${Date.now()}` cache-buster → `editor.chain().focus().setImage({ src: url }).run()`. Validation: `image/*` + ≤10MB (как у course-cover в Phase 2). nanoid из shared/lib (если есть) или crypto.randomUUID().
7. **Title editable inline в header страницы.** `<Input v-model="title">` в breadcrumb-зоне. На blur → `lessonsStore.rename(id, title)` если изменилось. **Это новое поведение** vs Phase 3 (где title менялся только через rename-dialog). Оставляем оба пути нормально — rename-dialog для quick-edit из списка уроков, inline на странице урока для full-edit experience.
8. **Publish — Switch.** В header страницы рядом с label «Опубликовать урок». Если shadcn-vue `switch` не установлен — добавить через `npx shadcn-vue@latest add switch`. Toggle сразу мутирует БД через `togglePublish` action. Без отдельной Save кнопки.
9. **Init контента:** при первом mount урока — если `content_json === null` → стартовый документ `{ type: 'doc', content: [{ type: 'paragraph' }] }`. TipTap отрисует пустой параграф с placeholder «Начните писать или нажмите /...».
10. **Editor разрушается на route leave.** `onBeforeUnmount` → `editor.value?.destroy()` + flush autosave. Это критично — TipTap создаёт ProseMirror state, не очистил → leak.
11. **Read-only mode не нужен на Phase 4** (только студия автора). Подключим на Phase 6 для прохождения учеником.
12. **Lesson title editable не меняет slug.** Slug остаётся как при создании. Editing slug — отдельный эпик.

### Alternatives considered

- **HTML вместо JSON** в `content_json` — отверг, JSON структурный, lossless, легче для Phase 5 (test_block).
- **Sticky toolbar наверху** вместо bubble menu — отверг, дублирует функцию slash-меню для блоков и засоряет UI.
- **Code block с lowlight syntax highlight** — отверг для MVP, +200KB зависимостей.
- **Autosave через VueUse `useDebounceFn`** — отверг, TipTap'овский onUpdate реактивность не дружит.
- **Не editable title на этой странице** — отверг, лишний клик на rename-dialog для author flow.
- **Сохранение по explicit Save button** — отверг, Notion/Stepik-style autosave даёт лучший UX.

### Backwards-compat

Greenfield для widget и features. Один modify:
- `entities/lesson/model/store.ts` — добавляются 2 actions (`updateContent`, `togglePublish`). Существующие не трогаем.
- `pages/studio/courses/[id]/lessons/[lessonId]/edit.vue` — полная замена stub'а. E2e Phase 3 spec 2 (`клик по lessonRow ведёт на /lessons/[id]/edit`) проверяет URL-уровень, не сломается.

TDD: no (UI-работа на Vue + TipTap; reusable logic минимальный — autosave debounce ~5 строк, юнит-тест over-engineering для MVP; верифицируем Playwright e2e).

### Invariants

- TipTap-редактор уничтожается на route leave (`onBeforeUnmount` → `editor.destroy()`), иначе ProseMirror state и DOM listeners leak'аются.
- Autosave: между текущим состоянием TipTap и `lessons.content_json` в БД timeout не превышает 1.5s (debounce) + время вызова Supabase. Flush гарантирован на unmount и beforeunload.
- `content_json` всегда валидный TipTap JSON (либо `null`, либо `{ type: 'doc', content: [...] }`). Пустой документ хранится как `{ type: 'doc', content: [{ type: 'paragraph' }] }`.
- Image upload path: `lesson-images/<authUid>/<uuid>.<ext>` (per-user folder policy из 0004).
- Image URL в content_json всегда содержит `?v=${Date.now()}` cache-buster (конвенция CLAUDE.md).
- FSD-direction:
  - `widgets/lesson-editor` ← `entities/lesson`, `shared/lib`, `~/components/ui`
  - `pages/studio/courses/[id]/lessons/[lessonId]/edit.vue` ← `widgets/lesson-editor` + `entities/lesson`
  - `entities/lesson` ← только `~/shared`, `~~/types`, `~/components/ui`
- Все user-facing строки (slash-menu пункты, header labels, toasts, placeholder) на русском.
- Все mutating-запросы через `useSupabaseClient()`, RLS.

### Principles

- **Notion-style UX как референс.** Slash-меню + bubble menu, без sticky toolbar.
- **YAGNI на extensions.** Только то, что в scope. Lowlight, tables, video — отдельные эпики.
- **JSON content_json, не HTML.** Future-proof для Phase 5 (test_block).
- **Autosave с visible indicator.** Пользователь должен видеть статус.
- **Editor lifecycle hygiene.** Destroy on unmount, flush before navigate away.
- **e2e Playwright** для верификации.

TDD: no.

## Plan

Approach: Трёхфазная реализация — data+deps → core editor с автосохранением → UX-надстройки (slash + bubble + image + e2e). Splitting Phase 2 и 3 даёт rollback surface для slash-меню (самая нетривиальная часть из-за TipTap suggestion API).

### Phase 1 — Dependencies + data layer

**1.1** `app/package.json` (modify) — добавить prod deps:
- `@tiptap/vue-3`, `@tiptap/starter-kit`, `@tiptap/extension-placeholder`, `@tiptap/extension-image`, `@tiptap/suggestion`.
- Установка через `npm install --save @tiptap/vue-3 @tiptap/starter-kit @tiptap/extension-placeholder @tiptap/extension-image @tiptap/suggestion`.
- Verify `npm install` exit=0 и `npx nuxt typecheck` ещё зелёный (новые типы пока не используются).

**1.2** `app/app/entities/lesson/api/update-content.ts` (create, ~18 строк)
- `export async function updateLessonContent(client: SupabaseClient<Database>, id: string, contentJson: unknown): Promise<Lesson>` — `.from('lessons').update({ content_json: contentJson }).eq('id', id).select('*').single()`. На error → throw.

**1.3** `app/app/entities/lesson/api/toggle-publish.ts` (create, ~18 строк)
- `export async function toggleLessonPublish(client: SupabaseClient<Database>, id: string, isPublished: boolean): Promise<Lesson>` — `.update({ is_published: isPublished }).eq('id', id).select('*').single()`. На error → throw.

**1.4** `app/app/entities/lesson/model/store.ts` (modify, +20 строк)
- Импорт `updateLessonContent`, `toggleLessonPublish`.
- Новый action: `async function updateContent(id: string, contentJson: unknown): Promise<void>` — вызывает API, обновляет local `lessons.value[idx].content_json`.
- Новый action: `async function togglePublish(id: string, isPublished: boolean): Promise<void>` — вызывает API, обновляет local `is_published`.
- Экспортировать в return: `updateContent`, `togglePublish`.

**1.5** `app/app/entities/lesson/index.ts` (no change — actions доступны через `useLessonsStore`)

- Commit: `feat(courses): TipTap deps + lesson content/publish API (Phase 4 foundation)`

### Phase 2 — Core editor (без slash menu и image)

**2.1** `app/app/widgets/lesson-editor/model/use-lesson-editor.ts` (create, ~130 строк)
- Сигнатура: `export function useLessonEditor(options: { lesson: Ref<Lesson | null>; onSave: (content: unknown) => Promise<void> }): { editor: Ref<Editor | null>; saveState: Ref<'idle' | 'saving' | 'saved'>; flushSave: () => Promise<void> }`.
- Внутри:
  - `editor = ref<Editor | null>(null)` — создаётся в `watch(options.lesson, ...)` при первом non-null lesson через `new Editor({ extensions, content })`.
  - Extensions: `StarterKit`, `Placeholder.configure({ placeholder: 'Начните писать или нажмите /...' })`, `Image.configure({ inline: false, allowBase64: false })`.
  - `content` init: `options.lesson.value.content_json ?? { type: 'doc', content: [{ type: 'paragraph' }] }`.
  - `onUpdate` callback: clearTimeout(saveTimer); saveState='idle'; saveTimer=setTimeout(flushSave, 1500).
  - `flushSave()`: если есть pending timer → clear; saveState='saving'; вызвать `options.onSave(editor.getJSON())`; saveState='saved' (через 2 секунды → 'idle' через ещё один setTimeout).
  - `onBeforeUnmount` → `flushSave()` (sync attempt) + `editor.value?.destroy()`.
  - `window.addEventListener('beforeunload', () => flushSave())` + cleanup на unmount.
- Invariants: editor destroy on unmount; autosave debounce ≤1.5s; flush на unmount/beforeunload.

**2.2** `app/app/widgets/lesson-editor/ui/LessonEditor.vue` (create, ~120 строк)
- Props: `lesson: Lesson`.
- Использует `useLessonEditor({ lesson: toRef(props, 'lesson'), onSave: (c) => lessonsStore.updateContent(props.lesson.id, c) })`.
- Template:
  - Save indicator (top-right или inline): `<span v-if="saveState === 'saving'">Сохранение...</span>`, `<span v-else-if="saveState === 'saved'">Сохранено</span>`.
  - `<EditorContent :editor="editor" class="prose ..." />` — prose классы Tailwind для базовой типографики.
  - shadcn-vue `prose` нет; делаем минимальные стили inline через `.tiptap` класс (`h1: text-3xl font-bold`, `h2: text-2xl`, `pre: bg-muted p-3 rounded`, etc.).

**2.3** `app/app/widgets/lesson-editor/index.ts` (create, ~3 строки)
- Barrel: `export { default as LessonEditor } from './ui/LessonEditor.vue'`.

**2.4** `app/app/pages/studio/courses/[id]/lessons/[lessonId]/edit.vue` (replace stub, ~150 строк)
- `definePageMeta({ ssr: false })`.
- `route` → `courseId`, `lessonId`.
- onMounted: ensure lesson loaded (fetch course→sections→lessons если стор пустой).
- Refs: `lesson = computed(() => lessonsStore.lessons.find(l => l.id === lessonId.value))`. Если undefined → toast «Урок не найден» + navigateTo back. **Capture в локальный ref** при first non-null чтобы избежать unmount race (паттерн `courseForDelete` из Phase 2).
- Header layout: breadcrumb «← К курсу» (NuxtLink) + editable title `<Input v-model="titleDraft" @blur="onTitleBlur">` + Switch «Опубликовать» (v-model bound к `is_published` через `lessonsStore.togglePublish`).
- `onTitleBlur`: если `titleDraft.trim() !== lesson.title` → `lessonsStore.rename(id, titleDraft.trim())`. Empty title → revert to original.
- Body: `<LessonEditor :lesson="capturedLesson" />`.
- Invariants: store actions через `useSupabaseClient()` + RLS; user-facing на русском.

- Commit: `feat(courses): TipTap lesson editor + autosave + publish toggle (Phase 4 core)`

### Phase 3 — Slash menu + Bubble menu + image upload + e2e

**3.1** `app/app/widgets/lesson-editor/model/image-upload.ts` (create, ~70 строк)
- `export async function pickAndUploadImage(client: SupabaseClient<Database>, authUid: string): Promise<string | null>` — создаёт `<input type="file" accept="image/*">` динамически, ждёт change, validates (image/*, ≤10MB), uploads через `client.storage.from('lesson-images').upload('${authUid}/${crypto.randomUUID()}.${ext}', file)`, getPublicUrl + `?v=${Date.now()}` cache-buster.
- Возвращает URL или `null` если отмена/ошибка (toast.error внутри на ошибки).
- `ext` извлекается из `file.name` (last `.`) или из `file.type.split('/')[1]`.

**3.2** `app/app/widgets/lesson-editor/model/slash-suggestion.ts` (create, ~100 строк)
- `export const slashItems: SlashItem[]` — массив пунктов меню:
  ```
  { name: 'Параграф', command: (editor) => editor.chain().focus().setParagraph().run() }
  { name: 'Заголовок 1', command: (editor) => editor.chain().focus().setHeading({level: 1}).run() }
  { name: 'Заголовок 2', ... }
  { name: 'Заголовок 3', ... }
  { name: 'Список', command: setBulletList }
  { name: 'Нумерованный список', command: setOrderedList }
  { name: 'Цитата', command: setBlockquote }
  { name: 'Блок кода', command: setCodeBlock }
  { name: 'Картинка', command: async (editor) => { const url = await pickAndUploadImage(...); if (url) editor.chain().focus().setImage({ src: url }).run() } }
  ```
- `export function createSlashSuggestion(options: { client, authUid }): SuggestionOptions` — config для `@tiptap/suggestion`:
  - `char: '/'`
  - `items({ query })`: filter `slashItems` по query (case-insensitive contains)
  - `render`: возвращает 4 callback'а (onStart, onUpdate, onKeyDown, onExit) — mount/unmount Vue-instance `SlashMenu.vue` через `createApp` или ref-based pattern. Используем `tippy.js` для positioning (стандартный TipTap recipe) — добавить как dep если не установлен.
  - `command({ editor, range, props })`: удаляет '/' + query из текста через `editor.chain().deleteRange(range)` потом вызывает `props.command(editor)`.

**3.3** `app/app/widgets/lesson-editor/ui/SlashMenu.vue` (create, ~80 строк)
- Props: `items: SlashItem[]`, `command: (item: SlashItem) => void`.
- Локальный `ref<number>` selectedIndex.
- Template: floating panel (absolute positioning через style props от Tippy) с list-item на каждый `items[i]`. Подсветка selectedIndex.
- Метод `onKeyDown(event)` (вызывается извне через `expose`): ArrowDown → selectedIndex++, ArrowUp → selectedIndex--, Enter → command(items[selectedIndex]), Esc → return true (close).

**3.4** `app/app/widgets/lesson-editor/ui/BubbleToolbar.vue` (create, ~60 строк)
- Props: `editor: Editor`.
- Template: TipTap `<BubbleMenu :editor>` обёртка с кнопками: Bold, Italic, Inline code, Strike.
- Каждая кнопка → `editor.chain().focus().toggle{Bold|Italic|Code|Strike}().run()`. `:class="{ active: editor.isActive('bold') }"` для подсветки.

**3.5** `app/app/widgets/lesson-editor/model/use-lesson-editor.ts` (modify, +25 строк)
- Импортировать `Suggestion` extension + `createSlashSuggestion`.
- В options добавить `client: SupabaseClient<Database>; authUid: string`.
- Добавить в extensions: `Suggestion.configure(createSlashSuggestion({ client: options.client, authUid: options.authUid }))`.

**3.6** `app/app/widgets/lesson-editor/ui/LessonEditor.vue` (modify, +15 строк)
- Импортировать `BubbleToolbar`.
- Получать `authUid = useSupabaseUser().value?.id` и `client = useSupabaseClient()` для передачи в `useLessonEditor`.
- В template добавить `<BubbleToolbar v-if="editor" :editor />` рядом с `<EditorContent>`.

**3.7** `app/app/widgets/lesson-editor/index.ts` (no change — barrel уже корректный).

**3.8** `app/tests/e2e/lesson-editor.spec.ts` (create, ~180 строк) — 5 спеков:
- Helper: `createLesson(page, courseTitle)` создаёт курс → модуль → урок и возвращает `{ courseId, lessonId }`.
1. **`страница редактора открывается без console errors`** — после createLesson + gotoHydrated, ожидаем breadcrumb «← К курсу», title input с lesson title, Switch «Опубликовать», EditorContent элемент. consoleErrors пуст.
2. **`набор текста и автосохранение`** — кликнуть в editor, ввести «Тестовый текст», подождать 2 секунды (debounce + flush), reload. Видим «Тестовый текст».
3. **`Markdown shortcut H1: # + space → heading`** — кликнуть в editor, ввести `# Заголовок`, нажать пробел. Видим `<h1>` через DOM. Reload → сохранилось.
4. **`toggle Опубликовать сохраняется`** — клик на Switch (или label), reload. Switch в ON state. Запрос к DB не делаем напрямую, верифицируем через UI state.
5. **`inline-edit title в header сохраняется`** — clear input, ввести `Новое название`, blur. Reload. Title обновлён в header.

- Commit: `feat(courses): slash menu + bubble toolbar + image upload + e2e (Phase 4 UX)`

### Order & dependencies

Фазы строго последовательно: Phase 2 импортирует store actions из Phase 1; Phase 3 модифицирует widget из Phase 2 и api/store не трогает.

### Backwards-compat

Greenfield для widget'а. Modify в Phase 1 (`entities/lesson/model/store.ts`) — добавляет actions, не меняет существующие. Modify в Phase 2 (`pages/.../lessons/[lessonId]/edit.vue`) — полная замена stub; existing e2e Phase 3 spec `создание урока внутри модуля inline и переход на страницу урока` проверяет URL pattern `/studio/courses/[id]/lessons/[uuid]/edit`, не лезет внутрь страницы — не сломается.

### Risks / rollback

- **TipTap setup в SSR-Nuxt:** ProseMirror использует DOM, нельзя рендерить на сервере. Mitigation: `definePageMeta({ ssr: false })` на edit-странице (стандарт у нас для студии). LessonEditor должен импортировать TipTap внутри `onMounted` или через dynamic import если будет SSR-проблема.
- **`@tiptap/suggestion` requires tippy.js или своя positioning logic:** TipTap docs показывают пример с tippy.js. Если tippy не хочется (+10KB), можно использовать absolute positioning через `editor.view.coordsAtPos` — handle сам. Решение в Phase 3 при реализации. Документировано как deviation если выберем не-tippy.
- **Autosave debounce + unmount flush race:** если пользователь печатает и сразу закрывает таб → beforeunload firе но sync supabase fetch может не успеть. Это known limitation для SPA — нельзя гарантировать sync save на browser unload. Accept'им (1.5s debounce достаточно небольшой). Mitigation для будущего: `navigator.sendBeacon` для последнего save (отдельный эпик).
- **Rollback стратегия:** Phase 3 можно откатить отдельно (slash menu = красивый UX, базовый editor из Phase 2 работает через Markdown shortcuts из StarterKit: `# `, `- `, `> `, ` ``` ` etc.). Phase 2 rollback оставляет stub-страницу из Phase 3 (известный безопасный state). Phase 1 deps стоят отдельно, не ломают.

## Verify

**Result:** passed

Positive:
- `npx nuxt typecheck` exit=0 (после фикса @reference).
- Playwright e2e suite: 19/21 passed + 2 DnD `test.fixme` (skipped). Все 6 lesson-editor спеков прошли.
- Manual chrome smoke: editor рендерится с initial content, slash-menu открывается на `/` (9 пунктов на русском), autosave persisted через reload, title inline-edit работает.

Negative:
- Editor с пустым `content_json` стартует с empty paragraph (не crash, placeholder visible).

Invariants:
- FSD direction в `widgets/lesson-editor`: импорты только из `~/shared`, `~/entities/lesson`, `~/components/ui`, `~~/types`, `@tiptap/*`, `@floating-ui/dom`, `vue-sonner` — clean.
- Editor lifecycle: `onBeforeUnmount` → `editor.destroy()` + `flushSave()` — present в use-lesson-editor.ts:97-101.
- Autosave debounce 1.5s + flush на `beforeunload` — verified в коде + смоук показал persist после reload.
- `content_json` init: `lesson.content_json ?? { type: 'doc', content: [{ type: 'paragraph' }] }`.
- Storage path `lesson-images/<authUid>/<uuid>.<ext>` через `pickAndUploadImage` (не triggered в smoke, но code matches plan).
- Russian: 13+ строк в widget'е, slash menu items на русском (visible in chrome).

Smoke: `Урок C` → slash menu открывается → 9 пунктов локализованы → reload показывает «Test heading» persisted.

Notes:
- **3 verify-find fixes**, все committed `b99b141`:
  1. **Tailwind v4 @reference (blocker)**: `<style scoped>` с `@apply` падал с `Cannot apply unknown utility class 'text-3xl'`. Tailwind v4 требует `@reference "~/assets/css/tailwind.css"` в начале scoped блока, иначе утилиты не разрешаются. Без фикса страница урока вообще не открывалась (HMR overlay), все 10 e2e тестов падали cascade'ом.
  2. **`useSupabaseUser()` v2 breaking change (critical)**: возвращает JWT payload где UUID в `sub`, не `id`. `user.value?.id` ВСЕГДА undefined → authUid null → slash extension никогда не подключался. Helper `extractId()` уже был в `shared/lib/require-user.ts` (не экспортирован) — добавил export, перевёл widget на него.
  3. **Consistency-fix (existing bugs)**: тот же `user.value?.id` использовался в `pages/profile.vue` (5 точек: load, save, upload avatar/cover, update URL) и `pages/studio/courses/[id]/index.vue:89` (cover upload). Все эти точки молча падали в `if (!authUid) return` guard. Заменил на `extractId(user.value)` везде. Это not-Phase-4-scope, но это известный bug который наш phase раскрыл — consistency-pass обязателен.
- `useLessonEditor` сигнатура изменена: `authUid` теперь `Ref<string | null>`, не `string | null` (implementer передавал value на момент вызова — когда user ещё резолвится). Watch ждёт пока оба `lesson` и `authUid` non-null, потом init editor.

## Conclusion

Outcome: TipTap-редактор урока с Notion-style UX (slash + bubble menu) + autosave + publish toggle + image upload через `lesson-images` storage; финальный коммит `c9cd87d`.

Invariants:
- Editor destroy on unmount + flush на beforeunload — verified в use-lesson-editor.ts (onBeforeUnmount + window listener).
- Autosave debounce 1.5s, snapshot перед await устраняет race condition при typing во время save.
- content_json init с `{type:'doc',content:[{type:'paragraph'}]}` если null — verified e2e (открывается без crash).
- Storage path `lesson-images/<authUid>/<uuid>.<ext>` + `?v=Date.now()` cache-buster — verified в image-upload.ts.
- FSD-direction: `widgets/lesson-editor` импорты только `~/shared`, `~/entities/lesson`, `~/components/ui`, `~~/types`, `@tiptap/*`, `@floating-ui/dom`, `vue-sonner` — grep чист.
- Все user-facing строки на русском — verified browser smoke (slash меню «Параграф/Заголовок 1-3/Список/Цитата/Блок кода/Картинка»).

Plan adherence:
- Minor deviations документированы implementer'ом и подтверждены: `shallowRef<Editor>` (TipTap class не для reactive Proxy), `editor ?? undefined` (EditorContent prop non-nullable type), content `as Record<string, unknown>` (Editor — class, не function — `Parameters<typeof Editor>` не работает), `BubbleMenu` from `@tiptap/vue-3/menus` sub-export (не main index), `Suggestion` обёрнут в `Extension.create({addProseMirrorPlugins})` (suggestion это plugin не extension), `authUid: Ref<string | null>` (не value — user резолвится async).

Review findings:
- **Critical** (fixed `c9cd87d`): autosave race — `pendingContent = null` после await затирало typing-during-save. Snapshot перед await решает: новые правки остаются в pendingContent и сохраняются debounce-tick'ом.
- **Important** (fixed `c9cd87d`): `@floating-ui/dom` использовался напрямую но был только transitive dep. Добавлен как explicit `^1.7.6` в `dependencies`.

Verify-stage fixes (committed `b99b141` до review):
- Tailwind v4 `@reference` directive в scoped `<style>` — без неё `@apply` падал и страница не открывалась (cascade'ом ронял все 10 e2e тестов).
- `useSupabaseUser()` v2 возвращает JWT payload (UUID в `sub`, не `id`). Helper `extractId()` уже был в `shared/lib/require-user.ts` — экспортирован, использован в widget. **Consistency-fix:** тот же баг существовал в `pages/profile.vue` (5 точек) и `pages/studio/courses/[id]/index.vue` (cover upload) — cover/avatar upload там молча падали в guard. Заменил на `extractId` везде.

Future work:
- Suggestion-trigger по `\` или другому символу — текущий только `/`. Justification: Phase 4 scope ограничен Notion-style `/`.
- Image upload smoke в e2e (file input + storage) — Justification: e2e не покрыл upload UI flow в этой фазе, ручной chrome smoke не выполнен для image. Critical UI paths (autosave, publish, title-edit, h1 markdown) покрыты.
- Sticky toolbar как опция — отверг в design, оставлено в backlog.
- Code block с syntax highlight через lowlight — Justification: Design отверг (+200KB), отложено в отдельный эпик.

Verified by: Playwright e2e 6/6 lesson-editor + 13 existing + ручной chrome smoke (slash menu 9 пунктов, autosave persisted через reload).
