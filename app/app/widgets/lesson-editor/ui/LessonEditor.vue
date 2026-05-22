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
@reference "~/assets/css/tailwind.css";
@import '~/assets/css/tiptap-content.css';

.tiptap-content :deep(.ProseMirror) {
  @apply min-h-[40vh];
}
</style>
