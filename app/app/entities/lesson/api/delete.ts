import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '~~/types/database.types'

export async function deleteLesson(
  client: SupabaseClient<Database>,
  id: string,
): Promise<void> {
  const { error } = await client.from('lessons').delete().eq('id', id)
  if (error) throw error
}
