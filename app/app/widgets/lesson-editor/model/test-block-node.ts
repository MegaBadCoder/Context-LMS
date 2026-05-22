import { VueNodeViewRenderer } from '@tiptap/vue-3'
import { BaseTestBlock } from '~/entities/test-assignment'
import TestBlockNodeView from '../ui/TestBlockNodeView.vue'

export const TestBlock = BaseTestBlock.extend({
  addNodeView() {
    return VueNodeViewRenderer(TestBlockNodeView)
  },
})
