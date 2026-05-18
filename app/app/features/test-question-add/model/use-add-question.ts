import type { QuestionType } from '~/entities/test-question'
import { useQuestionsStore } from '~/entities/test-question'

export function useAddQuestion(testId: string) {
  const store = useQuestionsStore()

  async function addQuestion(type: QuestionType): Promise<string> {
    const q = await store.add(testId, type)
    return q.id
  }

  return { addQuestion }
}
