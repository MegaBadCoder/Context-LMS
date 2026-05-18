import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '~~/types/database.types'
import type { QuestionWithChildren } from '../model/types'

// Order: delete-children → insert-new-children → update-question. If insert
// fails mid-way the question_text on the existing row stays intact, so the
// author can re-open the editor and retry without losing the previous text.
export async function saveQuestion(
  client: SupabaseClient<Database>,
  q: QuestionWithChildren,
): Promise<void> {
  if (q.type === 'matching') {
    const { error: delError } = await client
      .from('test_match_pairs')
      .delete()
      .eq('question_id', q.id)
    if (delError) throw delError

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
    const { error: delError } = await client
      .from('test_answer_options')
      .delete()
      .eq('question_id', q.id)
    if (delError) throw delError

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

  const { error: qError } = await client
    .from('test_questions')
    .update({
      question_text: q.question_text,
      order_index: q.order_index,
      is_active: q.is_active,
    })
    .eq('id', q.id)
  if (qError) throw qError
}
