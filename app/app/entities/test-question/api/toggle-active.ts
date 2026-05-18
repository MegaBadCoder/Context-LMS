import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '~~/types/database.types'

export async function toggleQuestionActive(
  client: SupabaseClient<Database>,
  qid: string,
  isActive: boolean,
): Promise<void> {
  const { error } = await client
    .from('test_questions')
    .update({ is_active: isActive })
    .eq('id', qid)
  if (error) throw error
}
