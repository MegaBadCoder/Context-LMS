import type { SupabaseClient } from '@supabase/supabase-js'
import type { TestAssignment, Database } from '~~/types/database.types'

export type TestAssignmentPatch = Partial<
  Pick<
    TestAssignment,
    | 'passing_score'
    | 'max_attempts'
    | 'show_correct_answers'
    | 'is_required'
    | 'blocks_progress'
    | 'time_limit_min'
    | 'title_override'
    | 'order_index'
  >
>

export async function updateTestAssignment(
  client: SupabaseClient<Database>,
  id: string,
  patch: TestAssignmentPatch,
): Promise<TestAssignment> {
  const { data, error } = await client
    .from('test_assignments')
    .update(patch)
    .eq('id', id)
    .select('*')
    .single()
  if (error) throw error
  return data as TestAssignment
}
