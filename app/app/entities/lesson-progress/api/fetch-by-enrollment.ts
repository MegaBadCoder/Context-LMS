import { useSupabaseClient } from '#imports'
import type { Database, LessonProgress } from '~~/types/database.types'

export async function fetchLessonProgressByEnrollment(
  enrollmentId: string,
): Promise<LessonProgress[]> {
  const client = useSupabaseClient<Database>()

  const { data, error } = await client
    .from('lesson_progress')
    .select('*')
    .eq('enrollment_id', enrollmentId)
  if (error) throw error
  return data ?? []
}
