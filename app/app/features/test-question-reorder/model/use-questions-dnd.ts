import { useTypedSortable } from '~/shared/lib/sortable'
import { useQuestionsStore } from '~/entities/test-question'
import type { QuestionWithChildren } from '~/entities/test-question'
import type { MaybeRefOrGetter, MaybeElement } from '@vueuse/core'
import type { MaybeRef } from 'vue'

export function useQuestionsDnd(
  el: MaybeRefOrGetter<MaybeElement>,
  questions: MaybeRef<QuestionWithChildren[]>,
  testId: string,
) {
  const store = useQuestionsStore()

  return useTypedSortable(el, questions, {
    handle: '.drag-handle',
    animation: 150,
    onEnd: (evt) => {
      const list = Array.isArray(questions) ? questions : (questions as any).value as QuestionWithChildren[]
      const newList = [...list]
      const oldIdx = evt.oldIndex ?? 0
      const newIdx = evt.newIndex ?? 0
      const moved = newList.splice(oldIdx, 1)[0]
      if (moved !== undefined) {
        newList.splice(newIdx, 0, moved)
      }
      const orderedIds = newList.map((q) => q.id)
      store.reorder(testId, orderedIds)
    },
  })
}
