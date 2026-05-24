import { useSupabaseClient } from '#imports'
import type { CourseEnrollment, Database, EnrollmentStatus } from '~~/types/database.types'

export async function setEnrollmentStatus(args: {
  enrollmentId: string
  userId: string
  status: EnrollmentStatus
}): Promise<CourseEnrollment> {
  const client = useSupabaseClient<Database>()
  // Defense-in-depth: user_id = auth.uid() filter (matches 6b precedent in set-last-lesson.ts).
  const { data, error } = await client
    .from('course_enrollments')
    .update({
      status: args.status,
      completed_at: args.status === 'completed' ? new Date().toISOString() : null,
    })
    .eq('id', args.enrollmentId)
    .eq('user_id', args.userId)
    .select()
    .single()
  if (error) throw error
  return data
}
