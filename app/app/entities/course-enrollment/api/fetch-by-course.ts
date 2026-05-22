import { useSupabaseClient } from '#imports'
import type { Database, CourseEnrollment } from '~~/types/database.types'
import { requireUserId } from '~/shared/lib/require-user'

export async function fetchEnrollmentForCourse(courseId: string): Promise<CourseEnrollment | null> {
  const client = useSupabaseClient<Database>()
  const userId = await requireUserId()

  const { data, error } = await client
    .from('course_enrollments')
    .select()
    .eq('user_id', userId)
    .eq('course_id', courseId)
    .maybeSingle()
  if (error) throw error
  return data
}
