import type { SupabaseClient } from '@supabase/supabase-js'
import type { Lesson, Database } from '~~/types/database.types'

export interface CreateLessonInput {
  sectionId: string
  title: string
  slug: string
  orderIndex: number
}

export async function createLesson(
  client: SupabaseClient<Database>,
  input: CreateLessonInput,
): Promise<Lesson> {
  const { data, error } = await client
    .from('lessons')
    .insert({
      section_id: input.sectionId,
      title: input.title,
      slug: input.slug,
      order_index: input.orderIndex,
    })
    .select('*')
    .single()
  if (error) throw error
  return data as Lesson
}
