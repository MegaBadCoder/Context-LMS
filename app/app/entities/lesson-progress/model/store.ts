import { defineStore } from 'pinia'
import type { LessonProgress } from '~~/types/database.types'
import { fetchLessonProgressByEnrollment } from '../api/fetch-by-enrollment'
import { completeLesson } from '../api/complete'

export const useLessonProgressStore = defineStore('lesson-progress', () => {
  const byEnrollment = ref<Record<string, LessonProgress[]>>({})

  function isCompleted(enrollmentId: string, lessonId: string): boolean {
    return (
      byEnrollment.value[enrollmentId]?.find(
        (p) => p.lesson_id === lessonId && p.status === 'completed',
      ) !== undefined
    )
  }

  async function fetchByEnrollment(enrollmentId: string): Promise<void> {
    const rows = await fetchLessonProgressByEnrollment(enrollmentId)
    byEnrollment.value = { ...byEnrollment.value, [enrollmentId]: rows }
  }

  async function complete(args: { enrollmentId: string; lessonId: string }): Promise<void> {
    const row = await completeLesson(args)
    const existing = byEnrollment.value[args.enrollmentId] ?? []
    const idx = existing.findIndex((p) => p.lesson_id === args.lessonId)
    if (idx !== -1) {
      const updated = [...existing]
      updated[idx] = row
      byEnrollment.value = { ...byEnrollment.value, [args.enrollmentId]: updated }
    } else {
      byEnrollment.value = {
        ...byEnrollment.value,
        [args.enrollmentId]: [...existing, row],
      }
    }
  }

  return {
    byEnrollment,
    isCompleted,
    fetchByEnrollment,
    complete,
  }
})
