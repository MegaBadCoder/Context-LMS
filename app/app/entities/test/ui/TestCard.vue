<script setup lang="ts">
import { MoreHorizontal, Pencil, Trash2, FolderInput, Play } from 'lucide-vue-next'
import type { Test } from '~~/types/database.types'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '~/components/ui/dropdown-menu'
import { Button } from '~/components/ui/button'

const props = defineProps<{
  test: Test
}>()

const emit = defineEmits<{
  edit: []
  delete: []
  move: []
  preview: []
}>()

function formatRelativeTime(dateStr: string): string {
  const date = new Date(dateStr)
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24))

  if (diffDays === 0) return 'обновлено сегодня'
  if (diffDays === 1) return 'обновлено вчера'
  if (diffDays < 7) return `обновлено ${diffDays} дн. назад`
  if (diffDays < 30) return `обновлено ${Math.floor(diffDays / 7)} нед. назад`
  if (diffDays < 365) return `обновлено ${Math.floor(diffDays / 30)} мес. назад`
  return `обновлено ${Math.floor(diffDays / 365)} г. назад`
}
</script>

<template>
  <div
    class="rounded-lg border bg-card p-4 flex flex-col gap-2 group relative"
    :data-test-id="props.test.id"
  >
    <div class="flex items-start justify-between gap-2">
      <h3 class="font-semibold text-sm leading-snug line-clamp-2 flex-1">{{ props.test.title }}</h3>
      <DropdownMenu>
        <DropdownMenuTrigger as-child>
          <Button variant="ghost" size="icon-sm" class="shrink-0 -mt-0.5">
            <MoreHorizontal class="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem @click="emit('edit')">
            <Pencil class="mr-2 size-4" />
            Редактировать
          </DropdownMenuItem>
          <DropdownMenuItem @click="emit('move')">
            <FolderInput class="mr-2 size-4" />
            Переместить
          </DropdownMenuItem>
          <DropdownMenuItem disabled @click="emit('preview')">
            <Play class="mr-2 size-4" />
            Предпросмотр
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem class="text-destructive" @click="emit('delete')">
            <Trash2 class="mr-2 size-4" />
            Удалить
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>

    <p v-if="props.test.description" class="text-xs text-muted-foreground line-clamp-2">
      {{ props.test.description }}
    </p>

    <p class="text-xs text-muted-foreground mt-auto">
      {{ formatRelativeTime(props.test.updated_at) }}
    </p>
  </div>
</template>
