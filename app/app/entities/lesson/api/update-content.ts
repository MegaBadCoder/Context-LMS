import type { SupabaseClient } from '@supabase/supabase-js'
import type { Lesson, Database } from '~~/types/database.types'

export async function updateLessonContent(
  client: SupabaseClient<Database>,
  id: string,
  contentJson: unknown,
): Promise<Lesson> {
  const { data, error } = await client
    .from('lessons')
    .update({ content_json: contentJson })
    .eq('id', id)
    .select('*')
    .single()
  if (error) throw error
  return data as Lesson
}
