import { ref, shallowRef, watch, onMounted, onBeforeUnmount } from 'vue'
import type { Ref } from 'vue'
import { Editor } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import Placeholder from '@tiptap/extension-placeholder'
import Image from '@tiptap/extension-image'
import { toast } from 'vue-sonner'
import type { Lesson } from '~~/types/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '~~/types/database.types'
import { createSlashSuggestion } from './slash-suggestion'
import { TestBlock } from './test-block-node'

export function useLessonEditor(options: {
  lesson: Ref<Lesson | null>
  onSave: (content: unknown) => Promise<void>
  client?: SupabaseClient<Database>
  authUid?: Ref<string | null>
  onInsertTest?: () => Promise<{ assignmentId: string; gate: boolean } | null>
}): {
  editor: Ref<Editor | null>
  saveState: Ref<'idle' | 'saving' | 'saved'>
  flushSave: () => Promise<void>
} {
  const editor = shallowRef<Editor | null>(null)
  const saveState = ref<'idle' | 'saving' | 'saved'>('idle')

  let saveTimer: ReturnType<typeof setTimeout> | null = null
  let pendingContent: unknown = null

  function initEditor(lesson: Lesson, authUid: string | null) {
    const content = lesson.content_json ?? { type: 'doc', content: [{ type: 'paragraph' }] }

    const extensions = [
      StarterKit,
      Placeholder.configure({ placeholder: 'Начните писать или нажмите /...' }),
      Image.configure({ inline: false, allowBase64: false }),
      TestBlock,
    ]

    if (options.client && authUid) {
      extensions.push(
        createSlashSuggestion({ client: options.client, authUid, onInsertTest: options.onInsertTest }),
      )
    }

    editor.value = new Editor({
      content: content as Record<string, unknown>,
      extensions,
      onUpdate({ editor: e }) {
        pendingContent = e.getJSON()
        if (saveTimer) clearTimeout(saveTimer)
        saveState.value = 'idle'
        saveTimer = setTimeout(() => {
          void flushSave()
        }, 1500)
      },
    })
  }

  // Ждём пока оба lesson и authUid (если client передан) станут non-null.
  // Раньше initEditor запускался по первому non-null lesson, но в этот момент
  // useSupabaseUser() мог ещё резолвиться → authUid был null → slash extension
  // не подключался никогда, и slash-меню не работало.
  watch(
    [options.lesson, () => options.authUid?.value ?? null],
    ([lesson, authUid]) => {
      if (!editor.value && lesson && (!options.client || authUid)) {
        initEditor(lesson, authUid)
      }
    },
    { immediate: true },
  )

  async function flushSave(): Promise<void> {
    if (saveTimer) {
      clearTimeout(saveTimer)
      saveTimer = null
    }
    if (pendingContent === null) return
    // Snapshot перед await: если пользователь продолжает печатать во время сети,
    // onUpdate перезапишет pendingContent. Без snapshot мы бы занулили его после
    // await и потеряли новый ввод. Now: новые правки остаются в pendingContent,
    // и следующий debounce-tick их сохранит.
    const contentToSave = pendingContent
    pendingContent = null
    saveState.value = 'saving'
    try {
      await options.onSave(contentToSave)
      saveState.value = 'saved'
      setTimeout(() => {
        if (saveState.value === 'saved') saveState.value = 'idle'
      }, 2000)
    } catch {
      toast.error('Не удалось сохранить')
      saveState.value = 'idle'
    }
  }

  function handleBeforeUnload() {
    void flushSave()
  }

  onMounted(() => {
    window.addEventListener('beforeunload', handleBeforeUnload)
  })

  onBeforeUnmount(async () => {
    window.removeEventListener('beforeunload', handleBeforeUnload)
    await flushSave()
    editor.value?.destroy()
    editor.value = null
  })

  return { editor, saveState, flushSave }
}
