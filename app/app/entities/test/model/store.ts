import { defineStore } from 'pinia'
import type { Test } from '~~/types/database.types'
import { fetchAllTests } from '../api/fetch-all'
import { createTest, type CreateTestInput } from '../api/create'
import { renameTest } from '../api/rename'
import { updateTest, type TestPatch } from '../api/update'
import { moveTestToFolder } from '../api/move-to-folder'
import { deleteTest } from '../api/delete'

export const useTestsStore = defineStore('tests', () => {
  const tests = ref<Test[]>([])
  const loaded = ref(false)

  const byFolder = computed<Record<string, Test[]>>(() => {
    const result: Record<string, Test[]> = {}
    for (const t of tests.value) {
      const key = t.folder_id ?? '__root__'
      if (!result[key]) result[key] = []
      result[key].push(t)
    }
    return result
  })

  async function fetchAll(): Promise<void> {
    const client = useSupabaseClient()
    const user = useSupabaseUser()
    const userId = user.value?.id
    if (!userId) throw new Error('Пользователь не авторизован')
    const result = await fetchAllTests(client as Parameters<typeof fetchAllTests>[0], userId)
    tests.value = result
    loaded.value = true
  }

  async function create(input: CreateTestInput): Promise<Test> {
    const client = useSupabaseClient()
    const user = useSupabaseUser()
    const userId = user.value?.id
    if (!userId) throw new Error('Пользователь не авторизован')
    const test = await createTest(client as Parameters<typeof createTest>[0], userId, input)
    tests.value.unshift(test)
    return test
  }

  async function rename(id: string, title: string): Promise<void> {
    const client = useSupabaseClient()
    const updated = await renameTest(client as Parameters<typeof renameTest>[0], id, title)
    const idx = tests.value.findIndex((t) => t.id === id)
    if (idx !== -1) tests.value[idx] = updated
  }

  async function update(id: string, patch: TestPatch): Promise<void> {
    const client = useSupabaseClient()
    const updated = await updateTest(client as Parameters<typeof updateTest>[0], id, patch)
    const idx = tests.value.findIndex((t) => t.id === id)
    if (idx !== -1) tests.value[idx] = updated
  }

  async function moveToFolder(id: string, folderId: string | null): Promise<void> {
    const client = useSupabaseClient()
    const updated = await moveTestToFolder(client as Parameters<typeof moveTestToFolder>[0], id, folderId)
    const idx = tests.value.findIndex((t) => t.id === id)
    if (idx !== -1) tests.value[idx] = updated
  }

  async function remove(id: string): Promise<void> {
    const client = useSupabaseClient()
    await deleteTest(client as Parameters<typeof deleteTest>[0], id)
    tests.value = tests.value.filter((t) => t.id !== id)
  }

  return { tests, byFolder, loaded, fetchAll, create, rename, update, moveToFolder, remove }
})
