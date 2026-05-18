<script setup lang="ts">
import { FoldersTree } from '~/widgets/folders-tree'
import { TestsLibrary } from '~/widgets/tests-library'
import { useFoldersStore } from '~/entities/test-folder'
import { useTestsStore } from '~/entities/test'

definePageMeta({ ssr: false })

const route = useRoute()
const selectedFolderId = ref<string | null>(
  typeof route.query.folder === 'string' ? route.query.folder : null,
)
const foldersStore = useFoldersStore()
const testsStore = useTestsStore()

onMounted(async () => {
  await Promise.all([foldersStore.fetchAll(), testsStore.fetchAll()])
  // Sync testsCountByFolder from loaded tests
  const counts: Record<string, number> = {}
  for (const t of testsStore.tests) {
    if (t.folder_id) counts[t.folder_id] = (counts[t.folder_id] ?? 0) + 1
  }
  foldersStore.testsCountByFolder = counts
})

watch(selectedFolderId, (v) => {
  navigateTo({ query: { ...route.query, folder: v ?? undefined } }, { replace: true })
})
</script>

<template>
  <div class="min-h-svh grid grid-cols-[280px_1fr] gap-6 p-6">
    <FoldersTree v-model:selected-folder-id="selectedFolderId" />
    <TestsLibrary :selected-folder-id="selectedFolderId" @update:selected-folder-id="selectedFolderId = $event" />
  </div>
</template>
