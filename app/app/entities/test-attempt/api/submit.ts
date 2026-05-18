import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '~~/types/database.types'
import type { QuestionWithChildren } from '~/entities/test-question'
import { scoreQuestion, scoreAttempt, type ScoringQuestion, type ScoringResponse } from '~/shared/lib/test-scoring'
import type { ResponseData } from '../model/types'

export async function submitAttempt(
  client: SupabaseClient<Database>,
  attemptId: string,
  questionsSnapshot: QuestionWithChildren[],
  responses: Record<string, ResponseData>,
): Promise<void> {
  // 1. Filter to active questions only
  const activeQuestions = questionsSnapshot.filter((q) => q.is_active)

  // 2. Build scoring questions and score each
  const scoredRows: {
    attempt_id: string
    question_id: string
    response_data: ResponseData
    points_earned: number
    is_fully_correct: boolean
    maxPoints: number
  }[] = []

  for (const q of activeQuestions) {
    let sq: ScoringQuestion
    if (q.type === 'matching') {
      sq = {
        id: q.id,
        type: 'matching',
        pairs: q.pairs.map((p) => ({ id: p.id, correctMatch: p.match_text })),
      }
    } else {
      sq = {
        id: q.id,
        type: q.type,
        options: q.options.map((o) => ({ id: o.id, isCorrect: o.is_correct })),
      }
    }

    // 3. Get response or use "no response" default
    let response: ScoringResponse
    const stored = responses[q.id] as ScoringResponse | undefined
    if (stored) {
      response = stored
    } else if (q.type === 'single_choice') {
      response = { kind: 'single_choice', selectedOptionId: null }
    } else if (q.type === 'multiple_choice') {
      response = { kind: 'multiple_choice', selectedOptionIds: [] }
    } else {
      response = { kind: 'matching', selections: {} }
    }

    const { pointsEarned, maxPoints, isFullyCorrect } = scoreQuestion(sq, response)
    scoredRows.push({
      attempt_id: attemptId,
      question_id: q.id,
      response_data: response as ResponseData,
      points_earned: pointsEarned,
      is_fully_correct: isFullyCorrect,
      maxPoints,
    })
  }

  // 4. Batch insert test_attempt_answers
  const insertRows = scoredRows.map(({ maxPoints: _max, ...row }) => row)
  const { error: insertErr } = await client.from('test_attempt_answers').insert(insertRows)
  if (insertErr) throw insertErr

  // 5. Aggregate attempt-level scores
  const { score, maxScore, percentage } = scoreAttempt(
    scoredRows.map((r) => ({ pointsEarned: r.points_earned, maxPoints: r.maxPoints })),
    null,
  )

  // 6. Update test_attempts — is_passed is always null for preview
  const { error: updateErr } = await client
    .from('test_attempts')
    .update({
      finished_at: new Date().toISOString(),
      score,
      max_score: maxScore,
      percentage,
      is_passed: null,
    })
    .eq('id', attemptId)
  if (updateErr) throw updateErr
}
