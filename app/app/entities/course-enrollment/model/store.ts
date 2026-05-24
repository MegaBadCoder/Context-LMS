import { defineStore } from 'pinia'
import type { CourseEnrollment, EnrollmentStatus } from '~~/types/database.types'
import { fetchEnrollmentsByUser, type EnrichedEnrollment } from '../api/fetch-by-user'
import { enrollInCourse } from '../api/enroll'
import { fetchEnrollmentForCourse } from '../api/fetch-by-course'
import { setLastLesson as setLastLessonApi } from '../api/set-last-lesson'
import { setEnrollmentStatus as setEnrollmentStatusApi } from '../api/set-status'
import { requireUserId } from '~/shared/lib/require-user'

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

  async function setStatus(enrollmentId: string, status: EnrollmentStatus): Promise<void> {
    const userId = await requireUserId()
    const updated = await setEnrollmentStatusApi({ enrollmentId, userId, status })
    // Update byCourse if matching enrollment found
    for (const [courseId, enrollment] of Object.entries(byCourse.value)) {
      if (enrollment.id === enrollmentId) {
        byCourse.value = { ...byCourse.value, [courseId]: updated }
        break
      }
    }
    // Update byUser if matching enrollment found (preserve EnrichedEnrollment.courses)
    const userIdx = byUser.value.findIndex((e) => e.id === enrollmentId)
    if (userIdx !== -1) {
      const prev = byUser.value[userIdx]!
      const updatedByUser = [...byUser.value]
      updatedByUser[userIdx] = { courses: prev.courses, ...updated }
      byUser.value = updatedByUser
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
    setStatus,
  }
})
