import { useSupabaseClient } from '#imports'
import type { Database, LessonProgress } from '~~/types/database.types'

export async function startLesson(args: {
  enrollmentId: string
  lessonId: string
}): Promise<LessonProgress | null> {
  const client = useSupabaseClient<Database>()

  // Check existing row
  const { data: existing, error: fetchError } = await client
    .from('lesson_progress')
    .select()
    .eq('enrollment_id', args.enrollmentId)
    .eq('lesson_id', args.lessonId)
    .maybeSingle()
  if (fetchError) throw fetchError

  // Idempotent: once completed, stays completed
  if (existing && existing.status !== 'not_started') return null

  const { data, error } = await client
    .from('lesson_progress')
    .upsert(
      {
        enrollment_id: args.enrollmentId,
        lesson_id: args.lessonId,
        status: 'in_progress',
      },
      { onConflict: 'enrollment_id,lesson_id' },
    )
    .select()
    .single()
  if (error) throw error
  return data
}
