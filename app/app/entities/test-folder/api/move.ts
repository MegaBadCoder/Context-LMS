import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, TestFolder } from '~~/types/database.types'

export async function moveFolder(
  client: SupabaseClient<Database>,
  id: string,
  parentFolderId: string | null,
): Promise<TestFolder> {
  const { data, error } = await client
    .from('test_folders')
    .update({ parent_folder_id: parentFolderId })
    .eq('id', id)
    .select('*')
    .single()
  if (error) throw error
  return data as TestFolder
}
