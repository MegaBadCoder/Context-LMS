<script setup lang="ts">
import { MoreHorizontal, Pencil, Trash2, SquarePen } from 'lucide-vue-next'
import type { Lesson } from '~~/types/database.types'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '~/components/ui/dropdown-menu'
import { Button } from '~/components/ui/button'

const props = defineProps<{
  lesson: Lesson
}>()

const emit = defineEmits<{
  edit: []
  rename: []
  delete: []
}>()

function onRowClick() {
  emit('edit')
}

function onMenuClick(event: MouseEvent) {
  event.stopPropagation()
}
</script>

<template>
  <div
    class="flex items-center gap-2 rounded-md px-3 py-2 cursor-pointer select-none group hover:bg-accent/50 transition-colors"
    :data-lesson-id="props.lesson.id"
    @click="onRowClick"
  >
    <span class="flex-1 truncate text-sm">{{ props.lesson.title }}</span>

    <DropdownMenu>
      <DropdownMenuTrigger as-child @click="onMenuClick">
        <Button
          variant="ghost"
          size="icon-sm"
          class="opacity-0 group-hover:opacity-100 shrink-0"
          aria-label="Действия с уроком"
        >
          <MoreHorizontal class="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" @click.stop>
        <DropdownMenuItem @click="emit('edit')">
          <SquarePen class="mr-2 size-4" />
          Редактировать
        </DropdownMenuItem>
        <DropdownMenuItem @click="emit('rename')">
          <Pencil class="mr-2 size-4" />
          Переименовать
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem class="text-destructive focus:text-destructive" @click="emit('delete')">
          <Trash2 class="mr-2 size-4" />
          Удалить
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  </div>
</template>
