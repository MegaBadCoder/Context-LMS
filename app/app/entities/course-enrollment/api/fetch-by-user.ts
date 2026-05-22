import { useSupabaseClient } from '#imports'
import type { Database, CourseEnrollment } from '~~/types/database.types'
import { requireUserId } from '~/shared/lib/require-user'

export type EnrichedEnrollment = CourseEnrollment & {
  courses: {
    id: string
    title: string
    cover_image: string | null
    slug: string
    author_user_id: string
  }
}

export async function fetchEnrollmentsByUser(): Promise<EnrichedEnrollment[]> {
  const client = useSupabaseClient<Database>()
  const userId = await requireUserId()

  const { data, error } = await client
    .from('course_enrollments')
    .select('*, courses(id, title, cover_image, slug, author_user_id)')
    .eq('user_id', userId)
  if (error) throw error
  return (data ?? []) as EnrichedEnrollment[]
}
