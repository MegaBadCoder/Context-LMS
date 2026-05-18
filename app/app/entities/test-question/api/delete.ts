import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '~~/types/database.types'

export async function deleteQuestion(
  client: SupabaseClient<Database>,
  qid: string,
): Promise<void> {
  const { error } = await client
    .from('test_questions')
    .delete()
    .eq('id', qid)
  if (error) throw error
}
