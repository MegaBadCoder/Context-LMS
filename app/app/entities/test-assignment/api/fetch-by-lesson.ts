import type { SupabaseClient } from '@supabase/supabase-js'
import type { TestAssignment, Database } from '~~/types/database.types'

export async function fetchAssignmentsByLesson(
  client: SupabaseClient<Database>,
  lessonId: string,
): Promise<TestAssignment[]> {
  const { data, error } = await client
    .from('test_assignments')
    .select('*')
    .eq('lesson_id', lessonId)
    .order('created_at', { ascending: true })
  if (error) throw error
  return data ?? []
}
