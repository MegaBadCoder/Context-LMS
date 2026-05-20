import type { SupabaseClient } from '@supabase/supabase-js'
import type { Course, Database } from '~~/types/database.types'

export type CoursePatch = Partial<Omit<Course, 'id' | 'author_user_id' | 'created_at' | 'updated_at'>>

export async function updateCourse(
  client: SupabaseClient<Database>,
  id: string,
  patch: CoursePatch,
): Promise<Course> {
  const { data, error } = await client
    .from('courses')
    .update(patch)
    .eq('id', id)
    .select('*')
    .single()
  if (error) throw error
  return data as Course
}
