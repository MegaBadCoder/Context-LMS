import { useSupabaseClient } from '#imports'
import type { Database } from '~~/types/database.types'
import { requireUserId } from '~/shared/lib/require-user'

export async function startPreview(testId: string): Promise<{ attemptId: string }> {
  const client = useSupabaseClient<Database>()
  const userId = await requireUserId()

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

export async function startReal(args: {
  testId: string
  assignmentId: string
  enrollmentId: string
}): Promise<{ attemptId: string }> {
  const client = useSupabaseClient<Database>()
  const userId = await requireUserId()

  const { count, error: cErr } = await client
    .from('test_attempts')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('test_id', args.testId)
    .eq('assignment_id', args.assignmentId)
    .eq('enrollment_id', args.enrollmentId)
  if (cErr) throw cErr

  const attemptNumber = (count ?? 0) + 1

  const { data, error } = await client
    .from('test_attempts')
    .insert({
      user_id: userId,
      test_id: args.testId,
      attempt_number: attemptNumber,
      assignment_id: args.assignmentId,
      enrollment_id: args.enrollmentId,
    })
    .select('id')
    .single()
  if (error) throw error
  return { attemptId: data.id }
}
