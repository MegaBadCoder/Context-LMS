import type { Editor, Range } from '@tiptap/core'
import { Extension } from '@tiptap/core'
import { computePosition, flip, shift, offset } from '@floating-ui/dom'
import { VueRenderer } from '@tiptap/vue-3'
import type { SuggestionOptions } from '@tiptap/suggestion'
import { Suggestion } from '@tiptap/suggestion'
import SlashMenu from '../ui/SlashMenu.vue'
import { pickAndUploadImage } from './image-upload'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '~~/types/database.types'

export interface SlashItem {
  name: string
  command: (ctx: { editor: Editor; range: Range }) => void | Promise<void>
}

export function createSlashSuggestion(opts: {
  client: SupabaseClient<Database>
  authUid: string
  onInsertTest?: () => Promise<{ assignmentId: string; gate: boolean } | null>
}): Extension {
  const items: SlashItem[] = [
    {
      name: 'Параграф',
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).setParagraph().run()
      },
    },
    {
      name: 'Заголовок 1',
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).setHeading({ level: 1 }).run()
      },
    },
    {
      name: 'Заголовок 2',
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).setHeading({ level: 2 }).run()
      },
    },
    {
      name: 'Заголовок 3',
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).setHeading({ level: 3 }).run()
      },
    },
    {
      name: 'Список',
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).toggleBulletList().run()
      },
    },
    {
      name: 'Нумерованный список',
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).toggleOrderedList().run()
      },
    },
    {
      name: 'Цитата',
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).toggleBlockquote().run()
      },
    },
    {
      name: 'Блок кода',
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).toggleCodeBlock().run()
      },
    },
    {
      name: 'Картинка',
      command: async ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).run()
        const url = await pickAndUploadImage(opts.client, opts.authUid)
        if (url) editor.chain().focus().setImage({ src: url }).run()
      },
    },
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
    },
  ]

  const suggestionOptions: Omit<SuggestionOptions, 'editor'> = {
    char: '/',
    items: ({ query }) =>
      items.filter((item) => item.name.toLowerCase().includes(query.toLowerCase())).slice(0, 10),
    // top-level command — TipTap вызывает его когда SlashMenu.vue делает
    // props.command(item). Без этого callback'а клик/Enter не делал ничего
    // (silent no-op), пункт меню подсвечивался но блок не применялся.
    command: ({ editor, range, props }) => {
      void (props as SlashItem).command({ editor, range })
    },
    render: () => {
      let component: VueRenderer
      let popup: HTMLElement
      let cleanupAutoUpdate: (() => void) | null = null

      const updatePosition = (props: { clientRect?: (() => DOMRect | null) | null }) => {
        const rect = props.clientRect?.()
        if (!rect || !popup) return
        void computePosition(
          { getBoundingClientRect: () => rect } as Element,
          popup,
          { placement: 'bottom-start', middleware: [offset(4), flip(), shift({ padding: 8 })] },
        ).then(({ x, y }) => {
          popup.style.left = `${x}px`
          popup.style.top = `${y}px`
        })
      }

      return {
        onStart(props) {
          component = new VueRenderer(SlashMenu, {
            props,
            editor: props.editor,
          })
          popup = component.element as HTMLElement
          popup.style.position = 'absolute'
          popup.style.zIndex = '50'
          document.body.appendChild(popup)

          updatePosition(props)
          const scrollHandler = () => updatePosition(props)
          window.addEventListener('scroll', scrollHandler, true)
          cleanupAutoUpdate = () => window.removeEventListener('scroll', scrollHandler, true)
        },
        onUpdate(props) {
          component?.updateProps(props)
          updatePosition(props)
        },
        onKeyDown(props) {
          if (props.event.key === 'Escape') {
            return true
          }
          const ref = component?.ref as
            | { onKeyDown?: (event: KeyboardEvent) => boolean }
            | undefined
          return ref?.onKeyDown?.(props.event) ?? false
        },
        onExit() {
          cleanupAutoUpdate?.()
          popup?.remove()
          component?.destroy()
        },
      }
    },
  }

  return Extension.create({
    name: 'slashSuggestion',
    addProseMirrorPlugins() {
      return [
        Suggestion({
          editor: this.editor,
          ...suggestionOptions,
        }),
      ]
    },
  })
}
