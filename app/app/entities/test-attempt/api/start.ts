import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '~~/types/database.types'

export async function startPreview(
  client: SupabaseClient<Database>,
  userId: string,
  testId: string,
): Promise<{ attemptId: string }> {
  // 1. Count existing preview attempts for this user+test (assignment_id IS NULL)
  const { count, error: cErr } = await client
    .from('test_attempts')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('test_id', testId)
    .is('assignment_id', null)
  if (cErr) throw cErr

  const attemptNumber = (count ?? 0) + 1

  // 2. Insert new attempt
  const { data, error } = await client
    .from('test_attempts')
    .insert({
      user_id: userId,
      test_id: testId,
      attempt_number: attemptNumber,
      assignment_id: null,
      enrollment_id: null,
    })
    .select('id')
    .single()
  if (error) throw error
  return { attemptId: data.id }
}
