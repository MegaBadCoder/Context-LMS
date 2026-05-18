import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, TestFolder } from '~~/types/database.types'

export async function renameFolder(
  client: SupabaseClient<Database>,
  id: string,
  name: string,
): Promise<TestFolder> {
  const { data, error } = await client
    .from('test_folders')
    .update({ name })
    .eq('id', id)
    .select('*')
    .single()
  if (error) throw error
  return data as TestFolder
}
