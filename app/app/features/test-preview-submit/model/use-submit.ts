import { submitAttempt, useAttemptDraftStore } from '~/entities/test-attempt'
import { useQuestionsStore } from '~/entities/test-question'

export function useSubmitPreview(attemptId: string, testId: string) {
  const draft = useAttemptDraftStore()
  const questions = useQuestionsStore()

  async function submit() {
    const snapshot = (questions.byTest[testId] ?? []).filter((q) => q.is_active)
    const responses = draft.getAll(attemptId)
    await submitAttempt(attemptId, snapshot, responses)
    draft.clear(attemptId)
    await navigateTo(`/studio/tests/${testId}/preview/${attemptId}/results`)
  }

  return { submit }
}
