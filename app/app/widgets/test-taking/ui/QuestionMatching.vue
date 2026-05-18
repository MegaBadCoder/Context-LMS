<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useAttemptDraftStore } from '~/entities/test-attempt'
import { useQuestionsStore } from '~/entities/test-question'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '~/components/ui/select'

const props = defineProps<{
  attemptId: string
  testId: string
  question: {
    id: string
    question_text: string
    pairs: { id: string; prompt_text: string; order_index: number }[]
  }
}>()

const draft = useAttemptDraftStore()
const questionsStore = useQuestionsStore()

// Shuffled match_text candidates from the questions store (which has full data)
const shuffledCandidates = ref<string[]>([])

onMounted(() => {
  const fullQuestions = questionsStore.byTest[props.testId] ?? []
  const fullQ = fullQuestions.find((q) => q.id === props.question.id)
  if (fullQ?.type === 'matching') {
    const texts = fullQ.pairs.map((p) => p.match_text)
    // Fisher-Yates shuffle
    const arr: string[] = [...texts]
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      const tmp = arr[i]!
      arr[i] = arr[j]!
      arr[j] = tmp
    }
    shuffledCandidates.value = arr
  }
})

const selections = computed<Record<string, string>>(() => {
  const r = draft.get(props.attemptId, props.question.id)
  if (r?.kind === 'matching') return r.selections
  return {}
})

function onSelect(pairId: string, matchText: string) {
  draft.set(props.attemptId, props.question.id, {
    kind: 'matching',
    selections: { ...selections.value, [pairId]: matchText },
  })
}

const sortedPairs = computed(() =>
  [...props.question.pairs].sort((a, b) => a.order_index - b.order_index),
)
</script>

<template>
  <div class="space-y-4">
    <p class="font-medium text-sm">{{ question.question_text }}</p>
    <div class="space-y-3">
      <div
        v-for="pair in sortedPairs"
        :key="pair.id"
        class="grid grid-cols-2 gap-4 items-center"
      >
        <span class="text-sm rounded-md border bg-muted px-3 py-2">{{ pair.prompt_text }}</span>
        <Select
          :model-value="selections[pair.id] ?? ''"
          @update:model-value="(v) => onSelect(pair.id, v as string)"
        >
          <SelectTrigger class="text-sm">
            <SelectValue placeholder="Выберите соответствие…" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem
              v-for="candidate in shuffledCandidates"
              :key="candidate"
              :value="candidate"
            >
              {{ candidate }}
            </SelectItem>
          </SelectContent>
        </Select>
      </div>
    </div>
  </div>
</template>
