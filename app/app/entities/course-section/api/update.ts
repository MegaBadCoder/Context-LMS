import type { SupabaseClient } from '@supabase/supabase-js'
import type { CourseSection, Database } from '~~/types/database.types'

export type SectionPatch = Partial<Pick<CourseSection, 'title' | 'description' | 'order_index'>>

export async function updateSection(
  client: SupabaseClient<Database>,
  id: string,
  patch: SectionPatch,
): Promise<CourseSection> {
  const { data, error } = await client
    .from('course_sections')
    .update(patch)
    .eq('id', id)
    .select('*')
    .single()
  if (error) throw error
  return data as CourseSection
}
