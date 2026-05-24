import { defineStore } from 'pinia'
import { ref } from 'vue'
import { fetchPassedByAssignments } from '../api/fetch-passed-by-assignments'

export const useAttemptPassedStore = defineStore('attempt-passed', () => {
  // enrollmentId → Set<assignmentId>
  // Use a Map wrapped in ref so replace-on-mutate triggers reactivity.
  const passedByEnrollment = ref<Record<string, Set<string>>>({})

  async function fetchPassed(args: {
    enrollmentId: string
    assignmentIds: string[]
    passingScoreById: Record<string, number>
  }): Promise<void> {
    const set = await fetchPassedByAssignments(args)
    // Replace entirely — reflects authoritative DB state.
    passedByEnrollment.value = { ...passedByEnrollment.value, [args.enrollmentId]: set }
  }

  function markPassed(enrollmentId: string, assignmentId: string): void {
    const existing = passedByEnrollment.value[enrollmentId]
    const next = existing ? new Set([...existing, assignmentId]) : new Set([assignmentId])
    // Replace to trigger reactivity.
    passedByEnrollment.value = { ...passedByEnrollment.value, [enrollmentId]: next }
  }

  function isPassed(enrollmentId: string, assignmentId: string): boolean {
    return passedByEnrollment.value[enrollmentId]?.has(assignmentId) ?? false
  }

  return {
    passedByEnrollment,
    fetchPassed,
    markPassed,
    isPassed,
  }
})
