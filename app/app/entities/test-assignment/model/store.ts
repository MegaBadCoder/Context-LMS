import { defineStore } from 'pinia'
import type { TestAssignment } from '~~/types/database.types'
import { fetchAssignmentsByLesson } from '../api/fetch-by-lesson'
import { createTestAssignment, type CreateTestAssignmentInput } from '../api/create'
import { updateTestAssignment, type TestAssignmentPatch } from '../api/update'

export const useTestAssignmentsStore = defineStore('test-assignments', () => {
  const assignments = ref<TestAssignment[]>([])
  const loadedLessons = ref<Set<string>>(new Set())

  function assignmentById(id: string): TestAssignment | undefined {
    return assignments.value.find((a) => a.id === id)
  }

  async function fetchByLesson(lessonId: string): Promise<void> {
    const client = useSupabaseClient()
    const result = await fetchAssignmentsByLesson(
      client as Parameters<typeof fetchAssignmentsByLesson>[0],
      lessonId,
    )
    // Remove existing assignments for this lesson then merge in fresh data
    assignments.value = assignments.value
      .filter((a) => a.lesson_id !== lessonId)
      .concat(result)
    loadedLessons.value = new Set([...loadedLessons.value, lessonId])
  }

  async function create(input: CreateTestAssignmentInput): Promise<TestAssignment> {
    const client = useSupabaseClient()
    const assignment = await createTestAssignment(
      client as Parameters<typeof createTestAssignment>[0],
      input,
    )
    assignments.value.push(assignment)
    return assignment
  }

  async function update(id: string, patch: TestAssignmentPatch): Promise<void> {
    const client = useSupabaseClient()
    const updated = await updateTestAssignment(
      client as Parameters<typeof updateTestAssignment>[0],
      id,
      patch,
    )
    const idx = assignments.value.findIndex((a) => a.id === id)
    if (idx !== -1) assignments.value[idx] = updated
  }

  return {
    assignments,
    loadedLessons,
    assignmentById,
    fetchByLesson,
    create,
    update,
  }
})
