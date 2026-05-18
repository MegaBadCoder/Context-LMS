import { defineStore } from 'pinia'
import type { QuestionType } from '~~/types/database.types'
import type { QuestionWithChildren } from './types'
import { fetchQuestionsForTest } from '../api/fetch-for-test'
import { insertEmptyQuestion } from '../api/insert-empty'
import { saveQuestion } from '../api/save'
import { toggleQuestionActive } from '../api/toggle-active'
import { deleteQuestion } from '../api/delete'
import { reorderQuestions } from '../api/reorder'

export const useQuestionsStore = defineStore('test-questions', () => {
  const byTest = ref<Record<string, QuestionWithChildren[]>>({})

  async function fetchForTest(testId: string): Promise<void> {
    const client = useSupabaseClient() as Parameters<typeof fetchQuestionsForTest>[0]
    byTest.value[testId] = await fetchQuestionsForTest(client, testId)
  }

  async function add(testId: string, type: QuestionType): Promise<QuestionWithChildren> {
    const client = useSupabaseClient() as Parameters<typeof insertEmptyQuestion>[0]
    const current = byTest.value[testId] ?? []
    const orderIndex = current.length
    const q = await insertEmptyQuestion(client, testId, type, orderIndex)
    byTest.value[testId] = [...current, q]
    return q
  }

  async function save(q: QuestionWithChildren): Promise<void> {
    const client = useSupabaseClient() as Parameters<typeof saveQuestion>[0]
    await saveQuestion(client, q)
    const testId = q.test_id
    const list = byTest.value[testId] ?? []
    byTest.value[testId] = list.map((item) => (item.id === q.id ? { ...q } : item))
  }

  async function toggleActive(qid: string, isActive: boolean): Promise<void> {
    const client = useSupabaseClient() as Parameters<typeof toggleQuestionActive>[0]
    await toggleQuestionActive(client, qid, isActive)
    // Update all test lists
    for (const testId of Object.keys(byTest.value)) {
      const list = byTest.value[testId]
      if (list) {
        byTest.value[testId] = list.map((q) =>
          q.id === qid ? { ...q, is_active: isActive } : q,
        )
      }
    }
  }

  async function remove(qid: string): Promise<void> {
    const client = useSupabaseClient() as Parameters<typeof deleteQuestion>[0]
    await deleteQuestion(client, qid)
    for (const testId of Object.keys(byTest.value)) {
      const list = byTest.value[testId]
      if (list) {
        byTest.value[testId] = list.filter((q) => q.id !== qid)
      }
    }
  }

  async function reorder(testId: string, orderedIds: string[]): Promise<void> {
    const client = useSupabaseClient() as Parameters<typeof reorderQuestions>[0]
    await reorderQuestions(client, testId, orderedIds)
    const list = byTest.value[testId]
    if (!list) return
    const idToQ = new Map<string, QuestionWithChildren>(list.map((q) => [q.id, q]))
    byTest.value[testId] = orderedIds
      .filter((id) => idToQ.has(id))
      .map((id, i) => {
        const q = idToQ.get(id)!
        return { ...q, order_index: i } as QuestionWithChildren
      })
  }

  return { byTest, fetchForTest, add, save, toggleActive, remove, reorder }
})
