import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { ResponseData } from './types'

export const useAttemptDraftStore = defineStore('test-attempt-draft', () => {
  const byAttempt = ref<Record<string, Record<string, ResponseData>>>({})

  function set(attemptId: string, questionId: string, response: ResponseData) {
    if (!byAttempt.value[attemptId]) byAttempt.value[attemptId] = {}
    byAttempt.value[attemptId][questionId] = response
  }

  function get(attemptId: string, questionId: string): ResponseData | undefined {
    return byAttempt.value[attemptId]?.[questionId]
  }

  function getAll(attemptId: string): Record<string, ResponseData> {
    return byAttempt.value[attemptId] ?? {}
  }

  function clear(attemptId: string) {
    delete byAttempt.value[attemptId]
  }

  return { byAttempt, set, get, getAll, clear }
})
