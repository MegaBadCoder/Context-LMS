import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, Test } from '~~/types/database.types'

export type TestPatch = Partial<Pick<Test, 'title' | 'description' | 'shuffle_questions'>>

export async function updateTest(
  client: SupabaseClient<Database>,
  id: string,
  patch: TestPatch,
): Promise<Test> {
  const { data, error } = await client
    .from('tests')
    .update(patch)
    .eq('id', id)
    .select('*')
    .single()
  if (error) throw error
  return data as Test
}
