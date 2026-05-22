import { useSupabaseClient } from '#imports'
import type { Database } from '~~/types/database.types'

export async function setLastLesson(enrollmentId: string, lessonId: string): Promise<void> {
  const client = useSupabaseClient<Database>()

  const { error } = await client
    .from('course_enrollments')
    .update({ last_lesson_id: lessonId })
    .eq('id', enrollmentId)
  if (error) throw error
}
