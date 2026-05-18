<script setup lang="ts">
import { computed } from 'vue'
import { useAttemptDraftStore } from '~/entities/test-attempt'
import { RadioGroup, RadioGroupItem } from '~/components/ui/radio-group'
import { Label } from '~/components/ui/label'

const props = defineProps<{
  attemptId: string
  question: {
    id: string
    question_text: string
    options: { id: string; option_text: string; order_index: number }[]
  }
}>()

const draft = useAttemptDraftStore()

const selectedOptionId = computed<string | null>(() => {
  const r = draft.get(props.attemptId, props.question.id)
  if (r?.kind === 'single_choice') return r.selectedOptionId
  return null
})

function onSelect(optionId: string) {
  draft.set(props.attemptId, props.question.id, {
    kind: 'single_choice',
    selectedOptionId: optionId,
  })
}
</script>

<template>
  <div class="space-y-4">
    <p class="font-medium text-sm">{{ question.question_text }}</p>
    <RadioGroup
      :model-value="selectedOptionId ?? ''"
      @update:model-value="(v) => onSelect(v as string)"
      class="space-y-2"
    >
      <div
        v-for="opt in question.options"
        :key="opt.id"
        class="flex items-center gap-2"
      >
        <RadioGroupItem :id="`opt-${opt.id}`" :value="opt.id" />
        <Label :for="`opt-${opt.id}`" class="cursor-pointer text-sm">{{ opt.option_text }}</Label>
      </div>
    </RadioGroup>
  </div>
</template>
