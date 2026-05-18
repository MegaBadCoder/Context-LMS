import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, TestFolder } from '~~/types/database.types'

export async function createFolder(
  client: SupabaseClient<Database>,
  userId: string,
  input: { name: string; parentFolderId: string | null },
): Promise<TestFolder> {
  // Compute next order_index for siblings under the same parent
  let siblingsQuery = client
    .from('test_folders')
    .select('order_index')
    .eq('author_user_id', userId)

  if (input.parentFolderId === null) {
    siblingsQuery = siblingsQuery.is('parent_folder_id', null)
  } else {
    siblingsQuery = siblingsQuery.eq('parent_folder_id', input.parentFolderId)
  }

  const { data: siblings, error: sibError } = await siblingsQuery
  if (sibError) throw sibError

  const maxIndex =
    siblings && siblings.length > 0
      ? Math.max(...siblings.map((s) => s.order_index ?? 0))
      : -1
  const nextIndex = maxIndex + 1

  const { data, error } = await client
    .from('test_folders')
    .insert({
      author_user_id: userId,
      name: input.name,
      order_index: nextIndex,
      parent_folder_id: input.parentFolderId ?? null,
    })
    .select('*')
    .single()
  if (error) throw error
  return data as TestFolder
}
