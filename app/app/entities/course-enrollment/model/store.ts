import { defineStore } from 'pinia'
import type { CourseEnrollment } from '~~/types/database.types'
import { fetchEnrollmentsByUser, type EnrichedEnrollment } from '../api/fetch-by-user'
import { enrollInCourse } from '../api/enroll'
import { fetchEnrollmentForCourse } from '../api/fetch-by-course'
import { setLastLesson as setLastLessonApi } from '../api/set-last-lesson'

export const useCourseEnrollmentsStore = defineStore('course-enrollments', () => {
  const byUser = ref<EnrichedEnrollment[]>([])
  const byCourse = ref<Record<string, CourseEnrollment>>({})
  const loaded = ref(false)

  function enrollmentByCourseId(courseId: string): CourseEnrollment | undefined {
    return byCourse.value[courseId]
  }

  async function fetchByUser(): Promise<void> {
    const rows = await fetchEnrollmentsByUser()
    byUser.value = rows
    loaded.value = true
  }

  async function fetchForCourse(courseId: string): Promise<void> {
    const row = await fetchEnrollmentForCourse(courseId)
    if (row) {
      byCourse.value = { ...byCourse.value, [courseId]: row }
    } else {
      const updated = { ...byCourse.value }
      delete updated[courseId]
      byCourse.value = updated
    }
  }

  async function enroll(courseId: string): Promise<CourseEnrollment> {
    const row = await enrollInCourse(courseId)
    byCourse.value = { ...byCourse.value, [courseId]: row }
    // Refresh byUser on next read — trigger a refetch
    await fetchByUser()
    return row
  }

  async function setLastLesson(enrollmentId: string, lessonId: string): Promise<void> {
    await setLastLessonApi(enrollmentId, lessonId)
    // Update byCourse if matching enrollment found
    for (const [courseId, enrollment] of Object.entries(byCourse.value)) {
      if (enrollment.id === enrollmentId) {
        byCourse.value = {
          ...byCourse.value,
          [courseId]: { ...enrollment, last_lesson_id: lessonId },
        }
        break
      }
    }
  }

  return {
    byUser,
    byCourse,
    loaded,
    enrollmentByCourseId,
    fetchByUser,
    fetchForCourse,
    enroll,
    setLastLesson,
  }
})
