import { useSupabaseClient } from '#imports'
import type { Database, LessonProgress } from '~~/types/database.types'

export async function completeLesson(args: {
  enrollmentId: string
  lessonId: string
}): Promise<LessonProgress> {
  const client = useSupabaseClient<Database>()

  const { data, error } = await client
    .from('lesson_progress')
    .upsert(
      {
        enrollment_id: args.enrollmentId,
        lesson_id: args.lessonId,
        status: 'completed',
        completed_at: new Date().toISOString(),
      },
      { onConflict: 'enrollment_id,lesson_id' },
    )
    .select()
    .single()
  if (error) throw error
  return data
}
