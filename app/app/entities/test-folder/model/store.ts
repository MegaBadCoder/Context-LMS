import { defineStore } from 'pinia'
import type { TestFolder } from '~~/types/database.types'
import { buildTree, type FolderNode, type FlatFolder } from '~/shared/lib/folder-tree'
import type { FolderDeleteMode } from './types'
import { fetchAllFolders } from '../api/fetch-all'
import { createFolder } from '../api/create'
import { renameFolder } from '../api/rename'
import { moveFolder } from '../api/move'
import { deleteFolder } from '../api/delete'

export const useFoldersStore = defineStore('test-folders', () => {
  const folders = ref<TestFolder[]>([])
  const testsCountByFolder = ref<Record<string, number>>({})
  const loaded = ref(false)

  const tree = computed<FolderNode[]>(() => {
    const flat: FlatFolder[] = folders.value.map((f) => ({
      id: f.id,
      parent_folder_id: f.parent_folder_id,
      name: f.name,
      order_index: f.order_index,
    }))
    return buildTree(flat, testsCountByFolder.value)
  })

  async function fetchAll(): Promise<void> {
    const client = useSupabaseClient()
    const user = useSupabaseUser()
    const userId = user.value?.id
    if (!userId) throw new Error('Пользователь не авторизован')
    const result = await fetchAllFolders(client as Parameters<typeof fetchAllFolders>[0], userId)
    folders.value = result
    loaded.value = true
  }

  async function create(name: string, parentFolderId: string | null): Promise<TestFolder> {
    const client = useSupabaseClient()
    const user = useSupabaseUser()
    const userId = user.value?.id
    if (!userId) throw new Error('Пользователь не авторизован')
    const folder = await createFolder(client as Parameters<typeof createFolder>[0], userId, { name, parentFolderId })
    folders.value.push(folder)
    return folder
  }

  async function rename(id: string, name: string): Promise<void> {
    const client = useSupabaseClient()
    const updated = await renameFolder(client as Parameters<typeof renameFolder>[0], id, name)
    const idx = folders.value.findIndex((f) => f.id === id)
    if (idx !== -1) folders.value[idx] = updated
  }

  async function move(id: string, parentFolderId: string | null): Promise<void> {
    const client = useSupabaseClient()
    const updated = await moveFolder(client as Parameters<typeof moveFolder>[0], id, parentFolderId)
    const idx = folders.value.findIndex((f) => f.id === id)
    if (idx !== -1) folders.value[idx] = updated
  }

  async function remove(id: string, mode: FolderDeleteMode): Promise<void> {
    const client = useSupabaseClient()
    await deleteFolder(client as Parameters<typeof deleteFolder>[0], id, mode)
    if (mode === 'move-children-up') {
      // Update parent references for moved children in local state
      const folder = folders.value.find((f) => f.id === id)
      if (folder) {
        const parentId = folder.parent_folder_id
        for (const f of folders.value) {
          if (f.parent_folder_id === id) {
            f.parent_folder_id = parentId
          }
        }
      }
    }
    folders.value = folders.value.filter((f) => f.id !== id)
  }

  return { folders, testsCountByFolder, tree, loaded, fetchAll, create, rename, move, remove }
})
