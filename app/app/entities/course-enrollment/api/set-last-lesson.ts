import { useSupabaseClient } from '#imports'
import type { Database } from '~~/types/database.types'
import { requireUserId } from '~/shared/lib/require-user'

export async function setLastLesson(enrollmentId: string, lessonId: string): Promise<void> {
  const client = useSupabaseClient<Database>()
  // RLS already enforces user_id = auth.uid() on update; user_id filter здесь
  // — defense-in-depth (catches API regressions before RLS would).
  const userId = await requireUserId()

  const { error } = await client
    .from('course_enrollments')
    .update({ last_lesson_id: lessonId })
    .eq('id', enrollmentId)
    .eq('user_id', userId)
  if (error) throw error
}
