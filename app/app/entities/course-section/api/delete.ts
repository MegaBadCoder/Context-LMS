import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '~~/types/database.types'

export async function deleteSection(
  client: SupabaseClient<Database>,
  id: string,
): Promise<void> {
  const { error } = await client.from('course_sections').delete().eq('id', id)
  if (error) throw error
}
