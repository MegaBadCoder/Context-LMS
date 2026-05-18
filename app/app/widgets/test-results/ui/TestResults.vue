<script setup lang="ts">
import { ref } from 'vue'
import type { ResultsPayload } from '~/entities/test-attempt'
import { startPreview } from '~/entities/test-attempt'
import { Badge } from '~/components/ui/badge'
import { Button } from '~/components/ui/button'
import { toast } from 'vue-sonner'

const props = defineProps<{
  payload: ResultsPayload
}>()

// Build a lookup: questionId -> answer
const answerMap = computed(() => {
  const map: Record<string, typeof props.payload.answers[0]> = {}
  for (const a of props.payload.answers) {
    map[a.question_id] = a
  }
  return map
})

function questionBorderClass(qId: string): string {
  const a = answerMap.value[qId]
  if (!a) return 'border-muted'
  if (a.is_fully_correct) return 'border-green-500'
  if (a.points_earned > 0) return 'border-yellow-500'
  return 'border-red-500'
}

function optionClass(qId: string, optId: string, isCorrect: boolean): string {
  const a = answerMap.value[qId]
  const response = a?.response_data
  const selected =
    response?.kind === 'single_choice'
      ? response.selectedOptionId === optId
      : response?.kind === 'multiple_choice'
        ? response.selectedOptionIds.includes(optId)
        : false

  if (isCorrect && selected) return 'text-green-700 font-semibold'
  if (isCorrect && !selected) return 'text-green-600'
  if (!isCorrect && selected) return 'text-red-600 line-through'
  return 'text-muted-foreground'
}

function matchClass(qId: string, pairId: string, correctMatch: string): string {
  const a = answerMap.value[qId]
  const response = a?.response_data
  if (response?.kind !== 'matching') return ''
  const selected = response.selections[pairId]
  if (selected === correctMatch) return 'text-green-700 font-semibold'
  if (selected) return 'text-red-600'
  return 'text-muted-foreground'
}

function maxPointsForQuestion(qId: string): number {
  const q = props.payload.questions.find((q) => q.id === qId)
  if (!q) return 0
  if (q.type === 'matching') return q.pairs.length
  if (q.type === 'single_choice') return 1
  // multiple_choice: number of correct options
  return q.options.filter((o) => o.is_correct).length
}

// Re-attempt
const user = useSupabaseUser()
const client = useSupabaseClient()
const restarting = ref(false)

async function handleRestart() {
  if (!user.value?.id) return
  restarting.value = true
  try {
    const { attemptId } = await startPreview(client as any, user.value.id, props.payload.test.id)
    await navigateTo(`/studio/tests/${props.payload.test.id}/preview/${attemptId}`)
  } catch (e) {
    toast.error(`Не удалось запустить повторный preview: ${(e as Error).message}`)
  } finally {
    restarting.value = false
  }
}

const score = computed(() => props.payload.attempt.score ?? 0)
const maxScore = computed(() => props.payload.attempt.max_score ?? 0)
const percentage = computed(() => props.payload.attempt.percentage ?? 0)
</script>

<template>
  <div class="max-w-3xl mx-auto space-y-6">
    <!-- Summary header -->
    <div class="rounded-lg border bg-card p-6 space-y-3">
      <div class="flex items-center justify-between gap-4">
        <h1 class="text-xl font-semibold">{{ payload.test.title }}</h1>
        <Badge variant="secondary">Preview, без зачёта</Badge>
      </div>
      <p class="text-3xl font-bold">
        {{ score }} из {{ maxScore }} баллов
        <span class="text-lg text-muted-foreground font-normal">({{ percentage }}%)</span>
      </p>
    </div>

    <!-- Per-question results -->
    <div
      v-for="q in payload.questions"
      :key="q.id"
      class="rounded-lg border-2 bg-card p-4 space-y-3"
      :class="questionBorderClass(q.id)"
    >
      <div class="flex items-center gap-2">
        <p class="font-medium text-sm flex-1">{{ q.question_text }}</p>
        <Badge variant="outline" class="shrink-0">
          {{ q.type === 'single_choice' ? 'Один ответ' : q.type === 'multiple_choice' ? 'Несколько ответов' : 'Сопоставление' }}
        </Badge>
      </div>

      <!-- Single / multiple choice options -->
      <template v-if="q.type === 'single_choice' || q.type === 'multiple_choice'">
        <ul class="space-y-1">
          <li
            v-for="opt in q.options"
            :key="opt.id"
            class="text-sm flex items-center gap-2"
            :class="optionClass(q.id, opt.id, opt.is_correct)"
          >
            <span class="size-2 rounded-full shrink-0"
              :class="opt.is_correct ? 'bg-green-500' : 'bg-muted-foreground/30'"
            />
            {{ opt.option_text }}
          </li>
        </ul>
      </template>

      <!-- Matching pairs -->
      <template v-else-if="q.type === 'matching'">
        <div class="space-y-2">
          <div
            v-for="pair in q.pairs"
            :key="pair.id"
            class="grid grid-cols-2 gap-4 text-sm"
          >
            <span class="rounded border bg-muted px-2 py-1">{{ pair.prompt_text }}</span>
            <div class="space-y-0.5">
              <span
                class="block"
                :class="matchClass(q.id, pair.id, pair.match_text)"
              >
                {{ (answerMap[q.id]?.response_data as any)?.selections?.[pair.id] || '—' }}
                <span v-if="(answerMap[q.id]?.response_data as any)?.selections?.[pair.id] !== pair.match_text"
                  class="text-green-600 ml-2"
                >
                  (верно: {{ pair.match_text }})
                </span>
              </span>
            </div>
          </div>
        </div>
      </template>

      <!-- Points row -->
      <p class="text-xs text-muted-foreground">
        Получено: {{ answerMap[q.id]?.points_earned ?? 0 }} из {{ maxPointsForQuestion(q.id) }}
      </p>
    </div>

    <!-- Actions -->
    <div class="flex items-center gap-3">
      <Button :disabled="restarting" @click="handleRestart">
        {{ restarting ? 'Запускаем…' : 'Пройти заново' }}
      </Button>
      <Button variant="outline" @click="navigateTo('/studio/tests')">
        Вернуться в студию
      </Button>
    </div>
  </div>
</template>
