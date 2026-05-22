import { VueNodeViewRenderer } from '@tiptap/vue-3'
import { BaseTestBlock } from '~/entities/test-assignment'
import ViewerTestBlockNodeView from '../ui/ViewerTestBlockNodeView.vue'

/** Invariant I1: parseHTML/renderHTML inherited from BaseTestBlock — identical to editor. */
export const ViewerTestBlock = BaseTestBlock.extend({
  addNodeView() {
    return VueNodeViewRenderer(ViewerTestBlockNodeView)
  },
})
