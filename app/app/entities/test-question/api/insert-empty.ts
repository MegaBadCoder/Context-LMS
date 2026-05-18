import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, QuestionType } from '~~/types/database.types'
import type { QuestionWithChildren } from '../model/types'

export async function insertEmptyQuestion(
  client: SupabaseClient<Database>,
  testId: string,
  type: QuestionType,
  defaultOrderIndex: number,
): Promise<QuestionWithChildren> {
  const { data: qData, error: qError } = await client
    .from('test_questions')
    .insert({
      test_id: testId,
      question_text: '',
      type,
      is_active: true,
      order_index: defaultOrderIndex,
    })
    .select()
    .single()
  if (qError) throw qError

  const questionId = qData.id

  if (type === 'matching') {
    const pairs = [
      { question_id: questionId, prompt_text: '', match_text: '', order_index: 0 },
      { question_id: questionId, prompt_text: '', match_text: '', order_index: 1 },
    ]
    const { data: pairsData, error: pairsError } = await client
      .from('test_match_pairs')
      .insert(pairs)
      .select()
    if (pairsError) throw pairsError

    return {
      ...qData,
      type: 'matching' as const,
      pairs: pairsData ?? [],
    }
  } else if (type === 'single_choice') {
    const options = [
      { question_id: questionId, option_text: '', is_correct: true, order_index: 0 },
      { question_id: questionId, option_text: '', is_correct: false, order_index: 1 },
    ]
    const { data: optData, error: optError } = await client
      .from('test_answer_options')
      .insert(options)
      .select()
    if (optError) throw optError

    return {
      ...qData,
      type: 'single_choice' as const,
      options: optData ?? [],
    }
  } else {
    // multiple_choice
    const options = [
      { question_id: questionId, option_text: '', is_correct: false, order_index: 0 },
      { question_id: questionId, option_text: '', is_correct: false, order_index: 1 },
      { question_id: questionId, option_text: '', is_correct: false, order_index: 2 },
    ]
    const { data: optData, error: optError } = await client
      .from('test_answer_options')
      .insert(options)
      .select()
    if (optError) throw optError

    return {
      ...qData,
      type: 'multiple_choice' as const,
      options: optData ?? [],
    }
  }
}
