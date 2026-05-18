import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '~~/types/database.types'

export async function reorderQuestions(
  client: SupabaseClient<Database>,
  _testId: string,
  orderedIds: string[],
): Promise<void> {
  await Promise.all(
    orderedIds.map((id, index) =>
      client
        .from('test_questions')
        .update({ order_index: index })
        .eq('id', id)
        .then(({ error }) => {
          if (error) throw error
        }),
    ),
  )
}
