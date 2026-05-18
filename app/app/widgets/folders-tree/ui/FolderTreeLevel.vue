<script setup lang="ts">
import { FolderRow, type TestFolder } from '~/entities/test-folder'
import type { FolderNode } from '~/shared/lib/folder-tree'

const props = defineProps<{
  nodes: FolderNode[]
  selectedFolderId: string | null
  indent: number
}>()

const emit = defineEmits<{
  select: [id: string]
  edit: [folder: TestFolder]
  delete: [folder: TestFolder]
  'create-child': [parentId: string]
}>()

// We import ourselves for recursion — Vue handles self-referencing components
// via the component name defined below

function nodeToFolderLike(node: FolderNode): TestFolder {
  return node as unknown as TestFolder
}
</script>

<template>
  <div
    v-for="node in props.nodes"
    :key="node.id"
  >
    <div :style="{ paddingLeft: `${props.indent * 16}px` }">
      <FolderRow
        :node="node"
        :is-selected="props.selectedFolderId === node.id"
        @select="emit('select', node.id)"
        @edit="emit('edit', nodeToFolderLike(node))"
        @delete="emit('delete', nodeToFolderLike(node))"
        @create-child="emit('create-child', node.id)"
      />
    </div>
    <FolderTreeLevel
      v-if="node.children.length > 0"
      :nodes="node.children"
      :selected-folder-id="props.selectedFolderId"
      :indent="props.indent + 1"
      @select="emit('select', $event)"
      @edit="emit('edit', $event)"
      @delete="emit('delete', $event)"
      @create-child="emit('create-child', $event)"
    />
  </div>
</template>
