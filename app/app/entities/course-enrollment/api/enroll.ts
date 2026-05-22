import { useSupabaseClient } from '#imports'
import type { Database, CourseEnrollment } from '~~/types/database.types'
import { requireUserId } from '~/shared/lib/require-user'

export async function enrollInCourse(courseId: string): Promise<CourseEnrollment> {
  const client = useSupabaseClient<Database>()
  const userId = await requireUserId()

  const { data, error } = await client
    .from('course_enrollments')
    .insert({ user_id: userId, course_id: courseId, status: 'active' })
    .select()
    .single()

  if (error) {
    // Postgres unique violation: already enrolled — fetch and return existing row
    if (error.code === '23505') {
      const { data: existing, error: fetchErr } = await client
        .from('course_enrollments')
        .select()
        .eq('user_id', userId)
        .eq('course_id', courseId)
        .single()
      if (fetchErr) throw fetchErr
      return existing
    }
    throw error
  }

  return data
}
