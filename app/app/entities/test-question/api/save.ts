import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '~~/types/database.types'
import type { QuestionWithChildren } from '../model/types'

export async function saveQuestion(
  client: SupabaseClient<Database>,
  q: QuestionWithChildren,
): Promise<void> {
  // Step 1: update the question row
  const { error: qError } = await client
    .from('test_questions')
    .update({
      question_text: q.question_text,
      order_index: q.order_index,
      is_active: q.is_active,
    })
    .eq('id', q.id)
  if (qError) throw qError

  if (q.type === 'matching') {
    // Step 2: delete old pairs
    const { error: delError } = await client
      .from('test_match_pairs')
      .delete()
      .eq('question_id', q.id)
    if (delError) throw delError

    // Step 3: insert new pairs
    if (q.pairs.length > 0) {
      const { error: insError } = await client
        .from('test_match_pairs')
        .insert(
          q.pairs.map((p, i) => ({
            question_id: q.id,
            prompt_text: p.prompt_text,
            match_text: p.match_text,
            order_index: i,
          })),
        )
      if (insError) throw insError
    }
  } else {
    // Step 2: delete old options
    const { error: delError } = await client
      .from('test_answer_options')
      .delete()
      .eq('question_id', q.id)
    if (delError) throw delError

    // Step 3: insert new options
    if (q.options.length > 0) {
      const { error: insError } = await client
        .from('test_answer_options')
        .insert(
          q.options.map((o, i) => ({
            question_id: q.id,
            option_text: o.option_text,
            is_correct: o.is_correct,
            order_index: i,
          })),
        )
      if (insError) throw insError
    }
  }
}
