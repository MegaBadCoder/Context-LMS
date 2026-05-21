import type { SupabaseClient } from '@supabase/supabase-js'
import type { CourseSection, Database } from '~~/types/database.types'

export async function fetchSectionsByCourse(
  client: SupabaseClient<Database>,
  courseId: string,
): Promise<CourseSection[]> {
  const { data, error } = await client
    .from('course_sections')
    .select('*')
    .eq('course_id', courseId)
    .order('order_index', { ascending: true })
  if (error) throw error
  return data ?? []
}
