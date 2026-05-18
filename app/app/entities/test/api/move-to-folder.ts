import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, Test } from '~~/types/database.types'

export async function moveTestToFolder(
  client: SupabaseClient<Database>,
  id: string,
  folderId: string | null,
): Promise<Test> {
  const { data, error } = await client
    .from('tests')
    .update({ folder_id: folderId })
    .eq('id', id)
    .select('*')
    .single()
  if (error) throw error
  return data as Test
}
