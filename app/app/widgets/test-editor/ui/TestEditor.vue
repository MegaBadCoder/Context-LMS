<template>
  <div class="space-y-6">
    <!-- Header -->
    <div class="flex items-center justify-between gap-4">
      <InlineTestTitle :test="test" />
      <div class="flex items-center gap-2">
        <!-- TODO Phase 6: replace with <PreviewButton :testId="test.id" /> -->
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger as-child>
              <span>
                <Button variant="outline" :disabled="true">Preview</Button>
              </span>
            </TooltipTrigger>
            <TooltipContent>Preview доступен в следующем релизе</TooltipContent>
          </Tooltip>
        </TooltipProvider>
        <Button variant="ghost" @click="navigateTo('/studio')">Назад</Button>
      </div>
    </div>

    <!-- Description -->
    <div class="space-y-2">
      <label class="text-sm font-medium">Описание</label>
      <Textarea
        v-model="localDescription"
        placeholder="Описание теста…"
        rows="3"
        @input="debouncedSave"
      />
    </div>

    <!-- Shuffle checkbox -->
    <div class="flex items-center gap-2">
      <Checkbox
        id="shuffle"
        :checked="localShuffle"
        @update:checked="(v: boolean) => { localShuffle = v; debouncedSave() }"
      />
      <label for="shuffle" class="cursor-pointer text-sm">Перемешивать вопросы</label>
    </div>

    <!-- Questions list -->
    <div class="space-y-2">
      <div class="flex items-center justify-between">
        <h2 class="text-base font-semibold">Вопросы ({{ questions.length }})</h2>
      </div>

      <div ref="listRef" class="space-y-2">
        <div
          v-for="(question, i) in questions"
          :key="question.id"
          :data-question-id="question.id"
        >
          <QuestionRow
            :question="question"
            :index="i + 1"
            @edit="emit('update:editingQuestionId', question.id)"
            @delete="openDeleteDialog(question.id)"
          />
        </div>
      </div>

      <div v-if="questions.length === 0" class="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
        Вопросов пока нет. Добавьте первый вопрос.
      </div>

      <!-- Add question dropdown -->
      <DropdownMenu>
        <DropdownMenuTrigger as-child>
          <Button variant="outline" :disabled="isAdding">
            <span v-if="isAdding">Добавление…</span>
            <span v-else>+ Добавить вопрос</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem @click="handleAddQuestion('single_choice')">
            Один правильный
          </DropdownMenuItem>
          <DropdownMenuItem @click="handleAddQuestion('multiple_choice')">
            Несколько правильных
          </DropdownMenuItem>
          <DropdownMenuItem @click="handleAddQuestion('matching')">
            Сопоставление
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  </div>

  <!-- Delete question dialog -->
  <DeleteQuestionDialog
    v-if="deletingQuestionId"
    :qid="deletingQuestionId"
    :open="deleteDialogOpen"
    @update:open="(v) => { deleteDialogOpen = v; if (!v) deletingQuestionId = null }"
  />
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useDebounceFn } from '@vueuse/core'
import { Button } from '~/components/ui/button'
import { Textarea } from '~/components/ui/textarea'
import { Checkbox } from '~/components/ui/checkbox'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '~/components/ui/dropdown-menu'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '~/components/ui/tooltip'
import { InlineTestTitle } from '~/features/test-rename'
import { useAddQuestion } from '~/features/test-question-add'
import { DeleteQuestionDialog } from '~/features/test-question-delete'
import { useQuestionsDnd } from '~/features/test-question-reorder'
import { QuestionRow, useQuestionsStore } from '~/entities/test-question'
import { useTestsStore } from '~/entities/test'
import type { Test } from '~/entities/test'
import type { QuestionType } from '~/entities/test-question'

const props = defineProps<{
  test: Test
}>()

const emit = defineEmits<{
  'update:editingQuestionId': [string | null]
}>()

const testsStore = useTestsStore()
const questionsStore = useQuestionsStore()

const questions = computed(() => questionsStore.byTest[props.test.id] ?? [])

// Local state for debounced fields
const localDescription = ref(props.test.description ?? '')
const localShuffle = ref(props.test.shuffle_questions)

watch(
  () => props.test,
  (t) => {
    localDescription.value = t.description ?? ''
    localShuffle.value = t.shuffle_questions
  },
)

const debouncedSave = useDebounceFn(async () => {
  await testsStore.update(props.test.id, {
    description: localDescription.value || null,
    shuffle_questions: localShuffle.value,
  })
}, 500)

// Add question
const { addQuestion } = useAddQuestion(props.test.id)
const isAdding = ref(false)

async function handleAddQuestion(type: QuestionType) {
  isAdding.value = true
  try {
    const newId = await addQuestion(type)
    emit('update:editingQuestionId', newId)
  } finally {
    isAdding.value = false
  }
}

// Delete dialog
const deletingQuestionId = ref<string | null>(null)
const deleteDialogOpen = ref(false)

function openDeleteDialog(qid: string) {
  deletingQuestionId.value = qid
  deleteDialogOpen.value = true
}

// DnD
const listRef = ref<HTMLElement | null>(null)
useQuestionsDnd(listRef, questions, props.test.id)
</script>
