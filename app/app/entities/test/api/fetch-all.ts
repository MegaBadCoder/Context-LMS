import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, Test } from '~~/types/database.types'

export async function fetchAllTests(
  client: SupabaseClient<Database>,
  userId: string,
): Promise<Test[]> {
  const { data, error } = await client
    .from('tests')
    .select('*')
    .eq('author_user_id', userId)
    .order('updated_at', { ascending: false })
  if (error) throw error
  return data ?? []
}
