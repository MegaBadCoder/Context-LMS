import { Node, mergeAttributes } from '@tiptap/core'

/**
 * BaseTestBlock — общая data-shape для Tiptap-узла test_block.
 * Не содержит NodeView — только сериализацию (parseHTML / renderHTML).
 *
 * Используется как:
 *   editor  → BaseTestBlock.extend({ addNodeView() { return VueNodeViewRenderer(...) } })
 *   viewer  → BaseTestBlock.extend({ addNodeView() { return VueNodeViewRenderer(...) } })
 *
 * Invariant I1: parseHTML/renderHTML идентичны в editor и viewer —
 * lessons.content_json всегда сериализуется одинаково.
 */
export const BaseTestBlock = Node.create({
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
})
