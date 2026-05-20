import type { SupabaseClient } from '@supabase/supabase-js'
import type { Course, Database } from '~~/types/database.types'

export async function fetchAllCourses(
  client: SupabaseClient<Database>,
  userId: string,
): Promise<Course[]> {
  const { data, error } = await client
    .from('courses')
    .select('*')
    .eq('author_user_id', userId)
    .order('created_at', { ascending: false })
  if (error) throw error
  return data ?? []
}
