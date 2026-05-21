<script setup lang="ts">
import { ChevronDown, ChevronRight, MoreHorizontal, Pencil, Trash2 } from 'lucide-vue-next'
import type { CourseSection } from '~~/types/database.types'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '~/components/ui/dropdown-menu'
import { Button } from '~/components/ui/button'

const props = defineProps<{
  section: CourseSection
  lessonsCount: number
  expanded: boolean
}>()

const emit = defineEmits<{
  'update:expanded': [value: boolean]
  rename: []
  delete: []
}>()

function pluralLessons(count: number): string {
  const mod10 = count % 10
  const mod100 = count % 100
  if (mod100 >= 11 && mod100 <= 14) return 'уроков'
  if (mod10 === 1) return 'урок'
  if (mod10 >= 2 && mod10 <= 4) return 'урока'
  return 'уроков'
}
</script>

<template>
  <div
    class="flex items-center gap-2 rounded-md border border-border/60 bg-card px-3 py-2.5 select-none group"
    :data-section-id="props.section.id"
  >
    <button
      type="button"
      class="shrink-0 text-muted-foreground hover:text-foreground transition-colors"
      @click="emit('update:expanded', !props.expanded)"
    >
      <ChevronDown v-if="props.expanded" class="size-4" />
      <ChevronRight v-else class="size-4" />
    </button>

    <span
      class="flex-1 truncate text-sm font-semibold cursor-pointer"
      @click="emit('update:expanded', !props.expanded)"
    >
      {{ props.section.title }}
    </span>

    <span class="text-xs text-muted-foreground shrink-0">
      {{ props.lessonsCount }} {{ pluralLessons(props.lessonsCount) }}
    </span>

    <DropdownMenu>
      <DropdownMenuTrigger as-child @click.stop>
        <Button
          variant="ghost"
          size="icon-sm"
          class="opacity-0 group-hover:opacity-100 shrink-0"
          aria-label="Действия с модулем"
        >
          <MoreHorizontal class="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" @click.stop>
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
