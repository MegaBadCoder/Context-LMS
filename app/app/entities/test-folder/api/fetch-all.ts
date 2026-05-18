import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, TestFolder } from '~~/types/database.types'

export async function fetchAllFolders(
  client: SupabaseClient<Database>,
  userId: string,
): Promise<TestFolder[]> {
  const { data, error } = await client
    .from('test_folders')
    .select('*')
    .eq('author_user_id', userId)
    .order('order_index', { ascending: true })
    .order('name', { ascending: true })
  if (error) throw error
  return data ?? []
}
