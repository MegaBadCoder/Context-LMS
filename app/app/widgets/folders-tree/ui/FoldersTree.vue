<script setup lang="ts">
import { Layers } from 'lucide-vue-next'
import { useFoldersStore, type TestFolder } from '~/entities/test-folder'
import { useTestsStore } from '~/entities/test'
import { CreateFolderDialog } from '~/features/test-folder-create'
import { RenameFolderDialog } from '~/features/test-folder-rename'
import { DeleteFolderDialog } from '~/features/test-folder-delete'
import { useFolderDnd } from '~/features/test-folder-move'
import FolderTreeLevel from './FolderTreeLevel.vue'

const props = defineProps<{
  selectedFolderId: string | null
}>()

const emit = defineEmits<{
  'update:selectedFolderId': [value: string | null]
}>()

const foldersStore = useFoldersStore()
const testsStore = useTestsStore()

// Dialog state
const createDialogOpen = ref(false)
const createDialogParentId = ref<string | null>(null)
const folderToRename = ref<TestFolder | null>(null)
const renameDialogOpen = ref(false)
const folderToDelete = ref<TestFolder | null>(null)
const deleteDialogOpen = ref(false)

const treeContainerRef = ref<HTMLElement | null>(null)
useFolderDnd(treeContainerRef, null)

// Total count: root tests + all folder tests
const totalCount = computed(() => {
  const rootTests = testsStore.byFolder['__root__']?.length ?? 0
  const folderTests = foldersStore.tree.reduce((sum, node) => sum + node.testsCountSubtree, 0)
  return rootTests + folderTests
})

function openCreateDialog(parentId: string | null) {
  createDialogParentId.value = parentId
  createDialogOpen.value = true
}

function openRenameDialog(folder: TestFolder) {
  folderToRename.value = folder
  renameDialogOpen.value = true
}

function openDeleteDialog(folder: TestFolder) {
  folderToDelete.value = folder
  deleteDialogOpen.value = true
}

</script>

<template>
  <div class="flex flex-col gap-1">
    <!-- "All tests" root row -->
    <div
      :class="[
        'flex items-center gap-2 rounded-md px-2 py-1.5 cursor-pointer select-none',
        props.selectedFolderId === null ? 'bg-accent text-accent-foreground' : 'hover:bg-accent/50',
      ]"
      @click="emit('update:selectedFolderId', null)"
    >
      <Layers class="size-4 shrink-0 text-muted-foreground" />
      <span class="flex-1 text-sm font-medium">Все тесты</span>
      <span class="text-xs text-muted-foreground">{{ totalCount }}</span>
    </div>

    <!-- Folder tree -->
    <div ref="treeContainerRef" data-parent-folder-id="">
      <FolderTreeLevel
        :nodes="foldersStore.tree"
        :selected-folder-id="props.selectedFolderId"
        :indent="0"
        @select="(id) => emit('update:selectedFolderId', id)"
        @edit="openRenameDialog"
        @delete="openDeleteDialog"
        @create-child="(id) => openCreateDialog(id)"
      />
    </div>

    <!-- Create folder dialog -->
    <CreateFolderDialog
      v-model:open="createDialogOpen"
      :default-parent-id="createDialogParentId"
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
  </div>
</template>
