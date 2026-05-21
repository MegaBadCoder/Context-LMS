import { Node, mergeAttributes } from '@tiptap/core'
import { VueNodeViewRenderer } from '@tiptap/vue-3'
import TestBlockNodeView from '../ui/TestBlockNodeView.vue'

export const TestBlock = Node.create({
  name: 'test_block',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      assignment_id: { default: '' },
      gate: { default: false },
    }
  },
  parseHTML() {
    return [{ tag: 'div[data-type="test-block"]' }]
  },
  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'test-block' })]
  },
  addNodeView() {
    return VueNodeViewRenderer(TestBlockNodeView)
  },
})
