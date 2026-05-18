import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, Test } from '~~/types/database.types'

export async function renameTest(
  client: SupabaseClient<Database>,
  id: string,
  title: string,
): Promise<Test> {
  const { data, error } = await client
    .from('tests')
    .update({ title })
    .eq('id', id)
    .select('*')
    .single()
  if (error) throw error
  return data as Test
}
