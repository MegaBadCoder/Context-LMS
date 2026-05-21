import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '~~/types/database.types'

export interface LessonMoveOp {
  id: string
  sectionId: string
  orderIndex: number
}

export async function moveAndReorderLessons(
  client: SupabaseClient<Database>,
  ops: LessonMoveOp[],
): Promise<void> {
  // Promise.all сам не проверяет supabase-js { data, error } — без явной проверки
  // ошибки RLS/CHECK молча проглатывались, optimistic update в store расходился с БД.
  await Promise.all(
    ops.map(async (op) => {
      const { error } = await client
        .from('lessons')
        .update({ section_id: op.sectionId, order_index: op.orderIndex })
        .eq('id', op.id)
      if (error) throw error
    }),
  )
}
