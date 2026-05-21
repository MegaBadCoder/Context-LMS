import type { SupabaseClient } from '@supabase/supabase-js'
import type { Lesson, Database } from '~~/types/database.types'

export async function fetchLessonsBySectionIds(
  client: SupabaseClient<Database>,
  sectionIds: string[],
): Promise<Lesson[]> {
  if (sectionIds.length === 0) return []
  const { data, error } = await client
    .from('lessons')
    .select('*')
    .in('section_id', sectionIds)
    .order('order_index', { ascending: true })
  if (error) throw error
  return data ?? []
}
