import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, Test } from '~~/types/database.types'

export interface CreateTestInput {
  title: string
  description: string | null
  folderId: string | null
  shuffleQuestions: boolean
}

export async function createTest(
  client: SupabaseClient<Database>,
  userId: string,
  input: CreateTestInput,
): Promise<Test> {
  const { data, error } = await client
    .from('tests')
    .insert({
      author_user_id: userId,
      title: input.title,
      description: input.description ?? null,
      folder_id: input.folderId ?? null,
      shuffle_questions: input.shuffleQuestions,
    })
    .select('*')
    .single()
  if (error) throw error
  return data as Test
}
