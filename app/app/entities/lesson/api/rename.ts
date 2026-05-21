import type { SupabaseClient } from '@supabase/supabase-js'
import type { Lesson, Database } from '~~/types/database.types'

export async function renameLesson(
  client: SupabaseClient<Database>,
  id: string,
  title: string,
): Promise<Lesson> {
  const { data, error } = await client
    .from('lessons')
    .update({ title })
    .eq('id', id)
    .select('*')
    .single()
  if (error) throw error
  return data as Lesson
}
