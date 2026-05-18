<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import type { TakingPayload } from '~/entities/test-attempt'
import { useSubmitPreview } from '~/features/test-preview-submit'
import { Badge } from '~/components/ui/badge'
import { Button } from '~/components/ui/button'
import QuestionSingleChoice from './QuestionSingleChoice.vue'
import QuestionMultipleChoice from './QuestionMultipleChoice.vue'
import QuestionMatching from './QuestionMatching.vue'

const props = defineProps<{
  payload: TakingPayload
}>()

const currentIndex = ref(0)
const displayedQuestions = ref<TakingPayload['questions']>([])

onMounted(() => {
  const qs = [...props.payload.questions]
  if (props.payload.test.shuffle_questions) {
    // Fisher-Yates shuffle
    for (let i = qs.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      const tmp = qs[i]!
      qs[i] = qs[j]!
      qs[j] = tmp
    }
  }
  displayedQuestions.value = qs
})

const currentQuestion = computed(() => displayedQuestions.value[currentIndex.value] ?? null)
const isFirst = computed(() => currentIndex.value === 0)
const isLast = computed(() => currentIndex.value === displayedQuestions.value.length - 1)

const { submit } = useSubmitPreview(
  props.payload.attempt.id,
  props.payload.test.id,
)

const submitting = ref(false)
async function handleSubmit() {
  submitting.value = true
  try {
    await submit()
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="max-w-3xl mx-auto space-y-6">
    <!-- Header -->
    <div class="flex items-center justify-between gap-4">
      <div class="flex items-center gap-3">
        <h1 class="text-xl font-semibold">{{ payload.test.title }}</h1>
        <Badge variant="secondary">Preview, без зачёта</Badge>
      </div>
      <span class="text-sm text-muted-foreground">
        Вопрос {{ currentIndex + 1 }} из {{ displayedQuestions.length }}
      </span>
    </div>

    <!-- Question navigator -->
    <div class="flex flex-wrap gap-1">
      <button
        v-for="(q, i) in displayedQuestions"
        :key="q.id"
        type="button"
        class="size-8 rounded text-xs font-medium transition-colors"
        :class="[
          i === currentIndex
            ? 'ring-2 ring-primary bg-primary text-primary-foreground'
            : 'bg-muted hover:bg-muted/80 text-foreground',
        ]"
        @click="currentIndex = i"
      >
        {{ i + 1 }}
      </button>
    </div>

    <!-- Question body -->
    <div class="rounded-lg border bg-card p-6 min-h-48">
      <template v-if="currentQuestion !== null">
        <QuestionSingleChoice
          v-if="currentQuestion!.type === 'single_choice'"
          :attempt-id="payload.attempt.id"
          :question="(currentQuestion as any)"
        />
        <QuestionMultipleChoice
          v-else-if="currentQuestion!.type === 'multiple_choice'"
          :attempt-id="payload.attempt.id"
          :question="(currentQuestion as any)"
        />
        <QuestionMatching
          v-else-if="currentQuestion!.type === 'matching'"
          :attempt-id="payload.attempt.id"
          :test-id="payload.test.id"
          :question="(currentQuestion as any)"
        />
      </template>
      <div v-else class="text-muted-foreground text-sm">Нет вопросов.</div>
    </div>

    <!-- Navigation footer -->
    <div class="flex items-center justify-between">
      <Button
        variant="outline"
        :disabled="isFirst"
        @click="currentIndex--"
      >
        ← Назад
      </Button>

      <Button
        v-if="!isLast"
        variant="outline"
        @click="currentIndex++"
      >
        Вперёд →
      </Button>
      <Button
        v-else
        :disabled="submitting"
        @click="handleSubmit"
      >
        {{ submitting ? 'Отправка…' : 'Завершить попытку' }}
      </Button>
    </div>
  </div>
</template>
