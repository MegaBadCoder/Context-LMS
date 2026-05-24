<script setup lang="ts">
import { shallowRef, watch, onBeforeUnmount, provide, toRef, nextTick } from 'vue'
import { Editor, EditorContent } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import Image from '@tiptap/extension-image'
import type { Lesson } from '~~/types/database.types'
import { ViewerTestBlock } from '../model/test-block-node'
import { useAttemptPassedStore } from '~/entities/test-attempt'

const props = defineProps<{
  lesson: Lesson
  mode?: 'preview' | 'real'
  enrollmentId?: string | null
}>()

const emit = defineEmits<{
  'update:gateState': [state: { hasGates: boolean; allPassed: boolean }]
}>()

provide('lessonViewerContext', {
  mode: toRef(props, 'mode'),
  enrollmentId: toRef(props, 'enrollmentId'),
})

const passedStore = useAttemptPassedStore()

const editor = shallowRef<Editor | null>(null)

// Closure-scoped (not reactive) — DOM node that we inject as placeholder
let placeholderEl: HTMLDivElement | null = null

function createPlaceholder(): HTMLDivElement {
  const el = document.createElement('div')
  el.className = 'tiptap-gate-placeholder'
  el.contentEditable = 'false'
  el.dataset.gatePlaceholder = '1'
  el.textContent = '🔒 Завершите тест выше, чтобы открыть остальной контент урока'
  return el
}

function cleanupGates(): void {
  if (placeholderEl?.parentNode) {
    placeholderEl.parentNode.removeChild(placeholderEl)
  }
  placeholderEl = null
  if (editor.value) {
    Array.from(editor.value.view.dom.children).forEach(child =>
      child.classList.remove('tiptap-gated-hidden'),
    )
  }
}

function applyGates(): void {
  if (!editor.value) return

  if (props.mode !== 'real' || !props.enrollmentId) {
    // Preview / no-context — no gating. Clean up any prior state.
    cleanupGates()
    emit('update:gateState', { hasGates: false, allPassed: true })
    return
  }

  // Walk top-level nodes to find gated test_blocks
  const gatedBlocks: Array<{ index: number; assignmentId: string }> = []
  editor.value.state.doc.forEach((node, _offset, index) => {
    if (
      node.type.name === 'test_block' &&
      node.attrs.gate === true &&
      typeof node.attrs.assignment_id === 'string' &&
      node.attrs.assignment_id !== ''
    ) {
      gatedBlocks.push({ index, assignmentId: node.attrs.assignment_id })
    }
  })

  if (gatedBlocks.length === 0) {
    cleanupGates()
    emit('update:gateState', { hasGates: false, allPassed: true })
    return
  }

  const enrollmentId = props.enrollmentId
  const lockedBlock = gatedBlocks.find(b => !passedStore.isPassed(enrollmentId!, b.assignmentId))

  if (!lockedBlock) {
    // All gates passed
    cleanupGates()
    emit('update:gateState', { hasGates: true, allPassed: true })
    return
  }

  // There is a locked block — emit, then apply DOM changes
  emit('update:gateState', { hasGates: true, allPassed: false })

  // Reset first (idempotent)
  cleanupGates()

  const domChildren = Array.from(editor.value.view.dom.children)

  // Hide everything after the locked test_block
  for (let i = lockedBlock.index + 1; i < domChildren.length; i++) {
    domChildren[i]?.classList.add('tiptap-gated-hidden')
  }

  // Insert placeholder right after the locked block
  placeholderEl = createPlaceholder()
  const nextSibling = domChildren[lockedBlock.index + 1] ?? null
  editor.value.view.dom.insertBefore(placeholderEl, nextSibling)
}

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
    void nextTick().then(applyGates)
  },
  { immediate: true },
)

// Re-apply gates when passed-store changes
watch(
  () => passedStore.passedByEnrollment,
  () => {
    void nextTick().then(applyGates)
  },
  { deep: true },
)

// Re-apply gates when mode changes
watch(
  () => props.mode,
  () => {
    void nextTick().then(applyGates)
  },
)

// Re-apply gates when enrollmentId changes
watch(
  () => props.enrollmentId,
  () => {
    void nextTick().then(applyGates)
  },
)

onBeforeUnmount(() => {
  cleanupGates()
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
