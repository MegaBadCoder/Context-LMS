import type { SupabaseClient } from '@supabase/supabase-js'
import type { CourseSection, Database } from '~~/types/database.types'

export async function renameSection(
  client: SupabaseClient<Database>,
  id: string,
  title: string,
): Promise<CourseSection> {
  const { data, error } = await client
    .from('course_sections')
    .update({ title })
    .eq('id', id)
    .select('*')
    .single()
  if (error) throw error
  return data as CourseSection
}
