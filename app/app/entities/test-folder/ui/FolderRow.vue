<script setup lang="ts">
import { Folder, MoreHorizontal, FolderPlus, Pencil, Trash2 } from 'lucide-vue-next'
import type { FolderNode } from '~/shared/lib/folder-tree'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '~/components/ui/dropdown-menu'
import { Button } from '~/components/ui/button'

const props = defineProps<{
  node: FolderNode
  isSelected: boolean
}>()

const emit = defineEmits<{
  select: []
  edit: []
  delete: []
  'create-child': []
}>()
</script>

<template>
  <div
    :class="[
      'flex items-center gap-2 rounded-md px-2 py-1.5 cursor-pointer select-none group',
      props.isSelected ? 'bg-accent text-accent-foreground' : 'hover:bg-accent/50',
    ]"
    :data-folder-id="props.node.id"
    @click="emit('select')"
  >
    <Folder class="size-4 shrink-0 text-muted-foreground" />
    <span class="flex-1 truncate text-sm">{{ props.node.name }}</span>
    <span class="text-xs text-muted-foreground shrink-0">{{ props.node.testsCountSubtree }}</span>

    <DropdownMenu>
      <DropdownMenuTrigger as-child @click.stop>
        <Button
          variant="ghost"
          size="icon-sm"
          class="opacity-0 group-hover:opacity-100 shrink-0"
        >
          <MoreHorizontal class="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" @click.stop>
        <DropdownMenuItem @click="emit('select')">
          Открыть
        </DropdownMenuItem>
        <DropdownMenuItem @click="emit('create-child')">
          <FolderPlus class="mr-2 size-4" />
          Новая подпапка
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem @click="emit('edit')">
          <Pencil class="mr-2 size-4" />
          Переименовать
        </DropdownMenuItem>
        <DropdownMenuItem class="text-destructive" @click="emit('delete')">
          <Trash2 class="mr-2 size-4" />
          Удалить
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  </div>
</template>
