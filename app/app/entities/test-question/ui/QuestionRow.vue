<template>
  <div
    class="flex items-center gap-3 rounded-lg border bg-card px-3 py-2 transition-opacity"
    :class="{ 'opacity-50': !question.is_active }"
  >
    <!-- Drag handle -->
    <GripVertical class="h-4 w-4 shrink-0 cursor-grab text-muted-foreground" />

    <!-- Index -->
    <span class="w-6 shrink-0 text-sm text-muted-foreground">{{ index }}.</span>

    <!-- Question text -->
    <span class="min-w-0 flex-1 truncate text-sm">
      {{ question.question_text || 'Без текста' }}
    </span>

    <!-- Hidden badge -->
    <span v-if="!question.is_active" class="shrink-0 text-xs text-muted-foreground">Скрыт</span>

    <!-- Type badge -->
    <Badge variant="secondary" class="shrink-0">{{ typeLabel }}</Badge>

    <!-- Counter -->
    <span class="shrink-0 text-xs text-muted-foreground">{{ counterText }}</span>

    <!-- Actions -->
    <ToggleActiveButton :is-active="question.is_active" :qid="question.id" />

    <DropdownMenu>
      <DropdownMenuTrigger as-child>
        <Button variant="ghost" size="icon" class="h-8 w-8">
          <MoreHorizontal class="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem @click="emit('edit')">Редактировать</DropdownMenuItem>
        <DropdownMenuItem class="text-destructive focus:text-destructive" @click="emit('delete')">
          Удалить
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { GripVertical, MoreHorizontal } from 'lucide-vue-next'
import { Badge } from '~/components/ui/badge'
import { Button } from '~/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '~/components/ui/dropdown-menu'
import { ToggleActiveButton } from '~/features/test-question-toggle-active'
import type { QuestionWithChildren } from '../model/types'

const props = defineProps<{
  question: QuestionWithChildren
  index: number
}>()

const emit = defineEmits<{
  edit: []
  delete: []
  'toggle-active': []
}>()

const typeLabel = computed(() => {
  if (props.question.type === 'single_choice') return 'Один из'
  if (props.question.type === 'multiple_choice') return 'Несколько'
  return 'Сопоставление'
})

const counterText = computed(() => {
  if (props.question.type === 'matching') {
    const count = props.question.pairs.length
    return `${count} ${pairsWord(count)}`
  } else {
    const count = props.question.options.length
    return `${count} ${variantsWord(count)}`
  }
})

function variantsWord(n: number): string {
  if (n % 10 === 1 && n % 100 !== 11) return 'вариант'
  if (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20)) return 'варианта'
  return 'вариантов'
}

function pairsWord(n: number): string {
  if (n % 10 === 1 && n % 100 !== 11) return 'пара'
  if (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20)) return 'пары'
  return 'пар'
}
</script>
