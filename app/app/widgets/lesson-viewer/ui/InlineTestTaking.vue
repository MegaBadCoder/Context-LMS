<script setup lang="ts">
// FSD: widget→widget peer import — accepted for Phase 6a, refactor candidate.
import { ref, computed } from 'vue'
import type { TakingPayload } from '~/entities/test-attempt'
import QuestionSingleChoice from '~/widgets/test-taking/ui/QuestionSingleChoice.vue'
import QuestionMultipleChoice from '~/widgets/test-taking/ui/QuestionMultipleChoice.vue'
import QuestionMatching from '~/widgets/test-taking/ui/QuestionMatching.vue'
import { Button } from '~/components/ui/button'

const props = defineProps<{
  attemptId: string
  payload: TakingPayload
  onSubmit: () => Promise<void>
}>()

const currentIndex = ref(0)
const submitting = ref(false)

const questions = computed(() => props.payload.questions)
const total = computed(() => questions.value.length)
const currentQuestion = computed(() => questions.value[currentIndex.value])
const isFirst = computed(() => currentIndex.value === 0)
const isLast = computed(() => currentIndex.value === total.value - 1)

function prev() {
  if (!isFirst.value) currentIndex.value--
}

function next() {
  if (!isLast.value) currentIndex.value++
}

async function submit() {
  submitting.value = true
  try {
    await props.onSubmit()
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="space-y-4">
    <div class="flex items-center justify-between text-sm text-muted-foreground">
      <span>Вопрос {{ currentIndex + 1 }} из {{ total }}</span>
    </div>

    <div v-if="currentQuestion">
      <QuestionSingleChoice
        v-if="currentQuestion.type === 'single_choice'"
        :attempt-id="attemptId"
        :question="currentQuestion"
      />
      <QuestionMultipleChoice
        v-else-if="currentQuestion.type === 'multiple_choice'"
        :attempt-id="attemptId"
        :question="currentQuestion"
      />
      <QuestionMatching
        v-else-if="currentQuestion.type === 'matching'"
        :attempt-id="attemptId"
        :test-id="payload.test.id"
        :question="currentQuestion"
      />
    </div>

    <div class="flex items-center justify-between pt-2">
      <Button
        variant="outline"
        size="sm"
        :disabled="isFirst"
        @click="prev"
      >
        Назад
      </Button>

      <Button
        v-if="!isLast"
        size="sm"
        @click="next"
      >
        Далее
      </Button>

      <Button
        v-else
        size="sm"
        :disabled="submitting"
        @click="submit"
      >
        {{ submitting ? 'Отправка…' : 'Завершить тест' }}
      </Button>
    </div>
  </div>
</template>
