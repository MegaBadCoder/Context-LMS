import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, TestAttempt } from '~~/types/database.types'

export type TakingPayload = {
  attempt: TestAttempt
  test: { id: string; title: string; shuffle_questions: boolean }
  questions: Array<
    | {
        id: string
        type: 'single_choice' | 'multiple_choice'
        question_text: string
        order_index: number
        options: { id: string; option_text: string; order_index: number }[]
      }
    | {
        id: string
        type: 'matching'
        question_text: string
        order_index: number
        pairs: { id: string; prompt_text: string; order_index: number }[]
      }
  >
}

export async function fetchAttemptForTaking(
  client: SupabaseClient<Database>,
  attemptId: string,
  currentUserId: string,
): Promise<TakingPayload> {
  // Fetch the attempt with test info
  const { data: attemptRow, error: aErr } = await client
    .from('test_attempts')
    .select('*, tests(id, title, shuffle_questions)')
    .eq('id', attemptId)
    .single()
  if (aErr) throw aErr

  const attempt = attemptRow as TestAttempt & {
    tests: { id: string; title: string; shuffle_questions: boolean }
  }

  // Defense in depth — RLS should already prevent this
  if (attempt.user_id !== currentUserId) {
    throw new Error('Попытка принадлежит другому пользователю')
  }

  const test = attempt.tests

  // Fetch active questions WITHOUT is_correct / match_text (Invariant 4)
  const { data: questionsRaw, error: qErr } = await client
    .from('test_questions')
    .select(
      'id, type, question_text, order_index, is_active, test_answer_options(id, option_text, order_index), test_match_pairs(id, prompt_text, order_index)',
    )
    .eq('test_id', test.id)
    .eq('is_active', true)
    .order('order_index')
  if (qErr) throw qErr

  const questions: TakingPayload['questions'] = (questionsRaw ?? []).map((row: any) => {
    if (row.type === 'matching') {
      return {
        id: row.id,
        type: 'matching' as const,
        question_text: row.question_text,
        order_index: row.order_index,
        pairs: (row.test_match_pairs ?? []).sort(
          (a: any, b: any) => a.order_index - b.order_index,
        ),
      }
    } else {
      return {
        id: row.id,
        type: row.type as 'single_choice' | 'multiple_choice',
        question_text: row.question_text,
        order_index: row.order_index,
        options: (row.test_answer_options ?? []).sort(
          (a: any, b: any) => a.order_index - b.order_index,
        ),
      }
    }
  })

  // Extract attempt fields (remove tests join)
  const { tests: _tests, ...attemptFields } = attemptRow as any
  return { attempt: attemptFields as TestAttempt, test, questions }
}
