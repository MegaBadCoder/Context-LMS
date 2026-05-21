<script setup lang="ts">
import { computed } from 'vue'
import { EditorContent } from '@tiptap/vue-3'
import { useSupabaseClient, useSupabaseUser } from '#imports'
import type { Lesson } from '~~/types/database.types'
import { useLessonsStore } from '~/entities/lesson'
import { extractId } from '~/shared/lib/require-user'
import { useLessonEditor } from '../model/use-lesson-editor'
import BubbleToolbar from './BubbleToolbar.vue'

const props = defineProps<{
  lesson: Lesson
  onInsertTest?: () => Promise<{ assignmentId: string; gate: boolean } | null>
}>()

const supabase = useSupabaseClient()
const user = useSupabaseUser()
// @nuxtjs/supabase v2 кладёт JWT payload — UUID находится в `sub`, не `id`.
// extractId покрывает оба случая (id или sub).
const authUid = computed(() => extractId(user.value) ?? null)

const lessonsStore = useLessonsStore()
const lessonRef = computed<Lesson | null>(() => props.lesson)

const { editor, saveState } = useLessonEditor({
  lesson: lessonRef,
  onSave: async (content) => {
    await lessonsStore.updateContent(props.lesson.id, content)
  },
  client: supabase,
  // Передаём Ref, не value — user может ещё резолвиться к моменту mount widget'а,
  // а initEditor должен дождаться его, иначе slash extension не подключается.
  authUid,
  onInsertTest: props.onInsertTest,
})
</script>

<template>
  <div>
    <div class="flex items-center justify-end h-6 text-xs text-muted-foreground">
      <span v-if="saveState === 'saving'">Сохранение…</span>
      <span v-else-if="saveState === 'saved'">Сохранено</span>
    </div>
    <BubbleToolbar v-if="editor" :editor="editor" />
    <EditorContent :editor="editor ?? undefined" class="tiptap-content" />
  </div>
</template>

<style scoped>
/* Tailwind v4 требует @reference для @apply в scoped Vue styles —
   иначе утилиты вроде text-3xl не разрешаются на этапе компиляции. */
@reference "~/assets/css/tailwind.css";

.tiptap-content :deep(.ProseMirror) {
  @apply min-h-[40vh] outline-none;
}
.tiptap-content :deep(h1) {
  @apply text-3xl font-bold mt-6 mb-3;
}
.tiptap-content :deep(h2) {
  @apply text-2xl font-semibold mt-5 mb-2;
}
.tiptap-content :deep(h3) {
  @apply text-xl font-semibold mt-4 mb-2;
}
.tiptap-content :deep(p) {
  @apply my-2 leading-relaxed;
}
.tiptap-content :deep(pre) {
  @apply bg-muted p-3 rounded-md my-3 font-mono text-sm overflow-x-auto;
}
.tiptap-content :deep(code) {
  @apply bg-muted px-1 py-0.5 rounded text-sm font-mono;
}
.tiptap-content :deep(pre code) {
  @apply bg-transparent p-0;
}
.tiptap-content :deep(ul) {
  @apply list-disc list-inside my-2 space-y-1;
}
.tiptap-content :deep(ol) {
  @apply list-decimal list-inside my-2 space-y-1;
}
.tiptap-content :deep(blockquote) {
  @apply border-l-4 border-muted-foreground/20 pl-4 my-3 italic;
}
.tiptap-content :deep(img) {
  @apply max-w-full rounded-md my-3;
}
.tiptap-content :deep(.ProseMirror p.is-editor-empty:first-child::before) {
  content: attr(data-placeholder);
  @apply text-muted-foreground float-left h-0 pointer-events-none;
}
</style>
