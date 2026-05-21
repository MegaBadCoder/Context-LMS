import type { SupabaseClient } from '@supabase/supabase-js'
import type { CourseSection, Database } from '~~/types/database.types'

export interface CreateSectionInput {
  courseId: string
  title: string
  orderIndex: number
}

export async function createSection(
  client: SupabaseClient<Database>,
  input: CreateSectionInput,
): Promise<CourseSection> {
  const { data, error } = await client
    .from('course_sections')
    .insert({
      course_id: input.courseId,
      title: input.title,
      order_index: input.orderIndex,
    })
    .select('*')
    .single()
  if (error) throw error
  return data as CourseSection
}
