import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '~~/types/database.types'

export async function deleteTest(
  client: SupabaseClient<Database>,
  id: string,
): Promise<void> {
  // Guard: check for active (unfinished) attempts
  const { count, error: countErr } = await client
    .from('test_attempts')
    .select('id', { count: 'exact', head: true })
    .eq('test_id', id)
    .is('finished_at', null)
  if (countErr) throw countErr

  if ((count ?? 0) > 0) {
    throw new Error('TEST_HAS_ACTIVE_ATTEMPTS')
  }

  const { error } = await client.from('tests').delete().eq('id', id)
  if (error) throw error
}
