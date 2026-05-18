<template>
  <Dialog :open="open" @update:open="handleOpenChange">
    <DialogContent class="max-w-2xl">
      <DialogHeader>
        <DialogTitle>{{ dialogTitle }}</DialogTitle>
      </DialogHeader>

      <div v-if="localQuestion" class="py-2">
        <QuestionEditorSingleChoice
          v-if="localQuestion.type === 'single_choice'"
          :question="localQuestion as ChoiceQuestion"
        />
        <QuestionEditorMultipleChoice
          v-else-if="localQuestion.type === 'multiple_choice'"
          :question="localQuestion as ChoiceQuestion"
        />
        <QuestionEditorMatching
          v-else-if="localQuestion.type === 'matching'"
          :question="localQuestion as MatchingQuestion"
        />
      </div>

      <DialogFooter class="gap-2">
        <Button
          variant="destructive"
          class="mr-auto"
          @click="showDeleteConfirm = true"
        >
          Удалить
        </Button>
        <Button variant="outline" @click="handleCancel">Отмена</Button>
        <Button @click="handleSave">Сохранить</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>

  <DeleteQuestionDialog
    v-if="localQuestion && showDeleteConfirm"
    :qid="localQuestion.id"
    :open="showDeleteConfirm"
    @update:open="(v) => { showDeleteConfirm = v; if (!v) emit('update:open', false) }"
  />
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { toast } from 'vue-sonner'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '~/components/ui/dialog'
import { Button } from '~/components/ui/button'
import {
  QuestionEditorSingleChoice,
  QuestionEditorMultipleChoice,
  QuestionEditorMatching,
  validateQuestion,
} from '~/features/test-question-edit'
import { DeleteQuestionDialog } from '~/features/test-question-delete'
import { useQuestionsStore } from '~/entities/test-question'
import type { QuestionWithChildren, ChoiceQuestion, MatchingQuestion } from '~/entities/test-question'

const props = defineProps<{
  question: QuestionWithChildren | null
  open: boolean
}>()

const emit = defineEmits<{
  'update:open': [boolean]
}>()

const store = useQuestionsStore()

const localQuestion = ref<QuestionWithChildren | null>(null)
const showDeleteConfirm = ref(false)

// Deep clone question when dialog opens
watch(
  () => props.question,
  (q) => {
    if (q) {
      localQuestion.value = JSON.parse(JSON.stringify(q))
    }
  },
  { immediate: true },
)

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen && props.question) {
      localQuestion.value = JSON.parse(JSON.stringify(props.question))
    }
    if (!isOpen) {
      showDeleteConfirm.value = false
    }
  },
)

const dialogTitle = computed(() => {
  if (!localQuestion.value) return 'Редактировать вопрос'
  if (localQuestion.value.type === 'single_choice') return 'Один правильный ответ'
  if (localQuestion.value.type === 'multiple_choice') return 'Несколько правильных ответов'
  return 'Сопоставление'
})

function handleCancel() {
  emit('update:open', false)
}

function handleOpenChange(v: boolean) {
  if (!v) emit('update:open', false)
}

async function handleSave() {
  if (!localQuestion.value) return
  const result = validateQuestion(localQuestion.value)
  if (!result.ok) {
    toast.error(result.message)
    return
  }
  await store.save(localQuestion.value)
  toast.success('Вопрос сохранён.')
  emit('update:open', false)
}
</script>
