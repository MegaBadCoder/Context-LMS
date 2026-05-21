import type { SupabaseClient } from '@supabase/supabase-js'
import type { Lesson, Database } from '~~/types/database.types'

export async function toggleLessonPublish(
  client: SupabaseClient<Database>,
  id: string,
  isPublished: boolean,
): Promise<Lesson> {
  const { data, error } = await client
    .from('lessons')
    .update({ is_published: isPublished })
    .eq('id', id)
    .select('*')
    .single()
  if (error) throw error
  return data as Lesson
}
