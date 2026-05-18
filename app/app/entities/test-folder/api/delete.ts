import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '~~/types/database.types'
import type { FolderDeleteMode } from '../model/types'

export async function deleteFolder(
  client: SupabaseClient<Database>,
  id: string,
  mode: FolderDeleteMode,
): Promise<void> {
  if (mode === 'reject-if-non-empty') {
    // Count child folders
    const { count: childCount, error: childErr } = await client
      .from('test_folders')
      .select('id', { count: 'exact', head: true })
      .eq('parent_folder_id', id)
    if (childErr) throw childErr

    // Count tests in this folder
    const { count: testCount, error: testErr } = await client
      .from('tests')
      .select('id', { count: 'exact', head: true })
      .eq('folder_id', id)
    if (testErr) throw testErr

    if ((childCount ?? 0) > 0 || (testCount ?? 0) > 0) {
      throw new Error('FOLDER_NOT_EMPTY')
    }

    const { error } = await client.from('test_folders').delete().eq('id', id)
    if (error) throw error
  } else {
    // 'move-children-up': get the folder's own parent first
    const { data: folder, error: folderErr } = await client
      .from('test_folders')
      .select('parent_folder_id')
      .eq('id', id)
      .single()
    if (folderErr) throw folderErr

    const parentId = (folder as { parent_folder_id: string | null }).parent_folder_id

    // Move child folders up
    const { error: moveFoldersErr } = await client
      .from('test_folders')
      .update({ parent_folder_id: parentId })
      .eq('parent_folder_id', id)
    if (moveFoldersErr) throw moveFoldersErr

    // Move tests up
    const { error: moveTestsErr } = await client
      .from('tests')
      .update({ folder_id: parentId })
      .eq('folder_id', id)
    if (moveTestsErr) throw moveTestsErr

    // Delete the folder
    const { error } = await client.from('test_folders').delete().eq('id', id)
    if (error) throw error
  }
}
