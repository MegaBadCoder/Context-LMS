<script setup lang="ts">
import { shallowRef, watch, onBeforeUnmount, provide, toRef } from 'vue'
import { Editor, EditorContent } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import Image from '@tiptap/extension-image'
import type { Lesson } from '~~/types/database.types'
import { ViewerTestBlock } from '../model/test-block-node'

const props = defineProps<{
  lesson: Lesson
  mode?: 'preview' | 'real'
  enrollmentId?: string | null
}>()

provide('lessonViewerContext', {
  mode: toRef(props, 'mode'),
  enrollmentId: toRef(props, 'enrollmentId'),
})

const editor = shallowRef<Editor | null>(null)

function createEditor(lesson: Lesson) {
  const content = lesson.content_json ?? { type: 'doc', content: [{ type: 'paragraph' }] }
  return new Editor({
    content: content as Record<string, unknown>,
    // Invariant I6: editable: false
    editable: false,
    extensions: [
      StarterKit,
      Image.configure({ inline: false, allowBase64: false }),
      ViewerTestBlock,
    ],
  })
}

// Re-mount editor when lesson.id changes
watch(
  () => props.lesson.id,
  () => {
    editor.value?.destroy()
    editor.value = createEditor(props.lesson)
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  editor.value?.destroy()
  editor.value = null
})
</script>

<template>
  <div :key="lesson.id" class="tiptap-content">
    <EditorContent :editor="editor ?? undefined" />
  </div>
</template>

<style scoped>
@import '~/assets/css/tiptap-content.css';
</style>
