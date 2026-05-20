import type { SupabaseClient } from '@supabase/supabase-js'
import type { Course, Database } from '~~/types/database.types'

export interface CreateCourseInput {
  title: string
  slug: string
}

export async function createCourse(
  client: SupabaseClient<Database>,
  userId: string,
  input: CreateCourseInput,
): Promise<Course> {
  const { data, error } = await client
    .from('courses')
    .insert({
      author_user_id: userId,
      title: input.title,
      slug: input.slug,
    })
    .select('*')
    .single()
  if (error) throw error
  return data as Course
}
