import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '~~/types/database.types'
import { updateSection } from './update'

export async function reorderSections(
  client: SupabaseClient<Database>,
  items: Array<{ id: string; orderIndex: number }>,
): Promise<void> {
  await Promise.all(
    items.map(({ id, orderIndex }) =>
      updateSection(client, id, { order_index: orderIndex }),
    ),
  )
}
