<script setup lang="ts">
import { FolderPlus, Plus } from 'lucide-vue-next'
import { useFoldersStore, FolderRow, type TestFolder } from '~/entities/test-folder'
import { useTestsStore, TestCard, type Test } from '~/entities/test'
import { CreateFolderDialog } from '~/features/test-folder-create'
import { RenameFolderDialog } from '~/features/test-folder-rename'
import { DeleteFolderDialog } from '~/features/test-folder-delete'
import { DeleteTestDialog } from '~/features/test-delete'
import { PreviewButton } from '~/features/test-preview-start'
import { Button } from '~/components/ui/button'
import type { FolderNode } from '~/shared/lib/folder-tree'

const props = defineProps<{
  selectedFolderId: string | null
}>()

const emit = defineEmits<{
  'update:selectedFolderId': [value: string | null]
}>()

const foldersStore = useFoldersStore()
const testsStore = useTestsStore()

// Dialog state
const createFolderOpen = ref(false)
const folderToRename = ref<TestFolder | null>(null)
const renameDialogOpen = ref(false)
const folderToDelete = ref<TestFolder | null>(null)
const deleteDialogOpen = ref(false)
const testToDelete = ref<Test | null>(null)
const deleteTestOpen = ref(false)

function findNode(nodes: FolderNode[], id: string): FolderNode | null {
  for (const n of nodes) {
    if (n.id === id) return n
    const found = findNode(n.children, id)
    if (found) return found
  }
  return null
}

const currentFolder = computed<FolderNode | null>(() => {
  if (!props.selectedFolderId) return null
  return findNode(foldersStore.tree, props.selectedFolderId)
})

const subfolders = computed<FolderNode[]>(() => {
  if (!props.selectedFolderId) {
    // Root level
    return foldersStore.tree
  }
  return currentFolder.value?.children ?? []
})

const tests = computed<Test[]>(() => {
  const key = props.selectedFolderId ?? '__root__'
  return testsStore.byFolder[key] ?? []
})

const isEmpty = computed(() => subfolders.value.length === 0 && tests.value.length === 0)

const breadcrumb = computed<string>(() => {
  if (!props.selectedFolderId) return 'Все тесты'
  if (currentFolder.value) return currentFolder.value.name
  return 'Все тесты'
})

const newTestHref = computed(() => {
  const base = '/studio/tests/new'
  return props.selectedFolderId ? `${base}?folder=${props.selectedFolderId}` : base
})

function nodeToFolder(node: FolderNode): TestFolder {
  return foldersStore.folders.find((f) => f.id === node.id)!
}

function openRenameDialog(folder: TestFolder) {
  folderToRename.value = folder
  renameDialogOpen.value = true
}

function openDeleteFolderDialog(folder: TestFolder) {
  folderToDelete.value = folder
  deleteDialogOpen.value = true
}

function openDeleteTestDialog(test: Test) {
  testToDelete.value = test
  deleteTestOpen.value = true
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <!-- Header -->
    <div class="flex items-center justify-between">
      <h2 class="text-xl font-semibold">{{ breadcrumb }}</h2>
      <div class="flex gap-2">
        <Button variant="outline" size="sm" @click="createFolderOpen = true">
          <FolderPlus class="mr-2 size-4" />
          Создать папку
        </Button>
        <Button size="sm" :as="'a'" :href="newTestHref">
          <Plus class="mr-2 size-4" />
          Создать тест
        </Button>
      </div>
    </div>

    <!-- Empty state -->
    <div v-if="isEmpty" class="flex flex-col items-center justify-center py-16 text-muted-foreground">
      <p class="text-sm">Папка пуста. Создайте первый тест.</p>
    </div>

    <template v-else>
      <!-- Subfolders section -->
      <div v-if="subfolders.length > 0" class="flex flex-col gap-2">
        <h3 class="text-sm font-medium text-muted-foreground uppercase tracking-wider">Подпапки</h3>
        <div class="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-2">
          <div
            v-for="node in subfolders"
            :key="node.id"
            class="rounded-lg border bg-card"
          >
            <FolderRow
              :node="node"
              :is-selected="false"
              @select="emit('update:selectedFolderId', node.id)"
              @edit="openRenameDialog(nodeToFolder(node))"
              @delete="openDeleteFolderDialog(nodeToFolder(node))"
              @create-child="createFolderOpen = true"
            />
          </div>
        </div>
      </div>

      <!-- Tests section -->
      <div v-if="tests.length > 0" class="flex flex-col gap-2">
        <h3 class="text-sm font-medium text-muted-foreground uppercase tracking-wider">Тесты</h3>
        <div class="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-4">
          <div
            v-for="test in tests"
            :key="test.id"
            class="relative"
          >
            <TestCard
              :test="test"
              @edit="navigateTo('/studio/tests/' + test.id)"
              @delete="openDeleteTestDialog(test)"
              @move="() => {}"
              @preview="() => {}"
            />
            <PreviewButton
              :test-id="test.id"
              variant="ghost"
              class="absolute top-2 right-8 size-7 p-0"
            />
          </div>
        </div>
      </div>
    </template>

    <!-- Create folder dialog -->
    <CreateFolderDialog
      v-model:open="createFolderOpen"
      :default-parent-id="props.selectedFolderId"
    />

    <!-- Rename folder dialog -->
    <RenameFolderDialog
      v-if="folderToRename"
      v-model:open="renameDialogOpen"
      :folder="folderToRename"
    />

    <!-- Delete folder dialog -->
    <DeleteFolderDialog
      v-if="folderToDelete"
      v-model:open="deleteDialogOpen"
      :folder="folderToDelete"
    />

    <!-- Delete test dialog -->
    <DeleteTestDialog
      v-if="testToDelete"
      v-model:open="deleteTestOpen"
      :test="testToDelete"
    />
  </div>
</template>
