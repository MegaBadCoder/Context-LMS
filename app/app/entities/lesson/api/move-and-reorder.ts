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
  await Promise.all(
    ops.map((op) =>
      client
        .from('lessons')
        .update({ section_id: op.sectionId, order_index: op.orderIndex })
        .eq('id', op.id),
    ),
  )
}
