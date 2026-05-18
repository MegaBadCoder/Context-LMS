import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '~~/types/database.types'
import type { QuestionWithChildren } from '../model/types'

export async function fetchQuestionsForTest(
  client: SupabaseClient<Database>,
  testId: string,
): Promise<QuestionWithChildren[]> {
  const { data, error } = await client
    .from('test_questions')
    .select('*, test_answer_options(*), test_match_pairs(*)')
    .eq('test_id', testId)
    .order('order_index')
  if (error) throw error

  return (data ?? []).map((row: any) => {
    if (row.type === 'matching') {
      const { test_answer_options: _dropped, test_match_pairs, ...question } = row
      return {
        ...question,
        type: 'matching' as const,
        pairs: test_match_pairs ?? [],
      }
    } else {
      const { test_answer_options, test_match_pairs: _dropped, ...question } = row
      return {
        ...question,
        type: row.type as 'single_choice' | 'multiple_choice',
        options: test_answer_options ?? [],
      }
    }
  })
}
