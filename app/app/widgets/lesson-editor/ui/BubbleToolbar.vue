<script setup lang="ts">
import { BubbleMenu } from '@tiptap/vue-3/menus'
import { Bold, Italic, Code, Strikethrough } from 'lucide-vue-next'
import type { Editor } from '@tiptap/core'

defineProps<{
  editor: Editor
}>()
</script>

<template>
  <BubbleMenu
    :editor="editor"
    :tippy-options="{ duration: 100 }"
    class="bg-popover border rounded-md shadow-md p-1 flex items-center gap-0.5"
  >
    <button
      type="button"
      :class="['p-1.5 rounded hover:bg-accent', editor.isActive('bold') && 'bg-accent']"
      title="Жирный"
      @click="editor.chain().focus().toggleBold().run()"
    >
      <Bold class="size-4" />
    </button>
    <button
      type="button"
      :class="['p-1.5 rounded hover:bg-accent', editor.isActive('italic') && 'bg-accent']"
      title="Курсив"
      @click="editor.chain().focus().toggleItalic().run()"
    >
      <Italic class="size-4" />
    </button>
    <button
      type="button"
      :class="['p-1.5 rounded hover:bg-accent', editor.isActive('code') && 'bg-accent']"
      title="Inline-код"
      @click="editor.chain().focus().toggleCode().run()"
    >
      <Code class="size-4" />
    </button>
    <button
      type="button"
      :class="['p-1.5 rounded hover:bg-accent', editor.isActive('strike') && 'bg-accent']"
      title="Зачёркнутый"
      @click="editor.chain().focus().toggleStrike().run()"
    >
      <Strikethrough class="size-4" />
    </button>
  </BubbleMenu>
</template>
