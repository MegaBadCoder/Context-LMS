import { useSupabaseClient, useSupabaseUser } from '#imports'
import type { Database } from '~~/types/database.types'

export async function startPreview(testId: string): Promise<{ attemptId: string }> {
  const client = useSupabaseClient<Database>()
  const user = useSupabaseUser()
  const userId = user.value?.id
  if (!userId) throw new Error('Пользователь не аутентифицирован')

  const { count, error: cErr } = await client
    .from('test_attempts')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('test_id', testId)
    .is('assignment_id', null)
  if (cErr) throw cErr

  const attemptNumber = (count ?? 0) + 1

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
