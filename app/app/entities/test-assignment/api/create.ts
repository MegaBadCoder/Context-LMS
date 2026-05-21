import type { SupabaseClient } from '@supabase/supabase-js'
import type { TestAssignment, TestShowAnswersMode, Database } from '~~/types/database.types'

export interface CreateTestAssignmentInput {
  testId: string
  lessonId: string
  passingScore?: number
  maxAttempts?: number | null
  showCorrectAnswers?: TestShowAnswersMode
}

export async function createTestAssignment(
  client: SupabaseClient<Database>,
  input: CreateTestAssignmentInput,
): Promise<TestAssignment> {
  const { data, error } = await client
    .from('test_assignments')
    .insert({
      test_id: input.testId,
      lesson_id: input.lessonId,
      passing_score: input.passingScore ?? 70,
      max_attempts: input.maxAttempts ?? null,
      show_correct_answers: input.showCorrectAnswers ?? 'after_pass',
      is_required: true,
      blocks_progress: false,
    })
    .select('*')
    .single()
  if (error) throw error
  return data as TestAssignment
}
