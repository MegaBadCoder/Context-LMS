<script setup lang="ts">
import { computed } from 'vue'
import { useAttemptDraftStore } from '~/entities/test-attempt'
import { Checkbox } from '~/components/ui/checkbox'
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

const selectedIds = computed<string[]>(() => {
  const r = draft.get(props.attemptId, props.question.id)
  if (r?.kind === 'multiple_choice') return r.selectedOptionIds
  return []
})

function onToggle(optionId: string, checked: boolean) {
  const current = selectedIds.value
  const next = checked ? [...current, optionId] : current.filter((id) => id !== optionId)
  draft.set(props.attemptId, props.question.id, {
    kind: 'multiple_choice',
    selectedOptionIds: next,
  })
}
</script>

<template>
  <div class="space-y-4">
    <p class="font-medium text-sm">{{ question.question_text }}</p>
    <p class="text-xs text-muted-foreground">Может быть несколько правильных ответов; штраф за неверные</p>
    <div class="space-y-2">
      <div
        v-for="opt in question.options"
        :key="opt.id"
        class="flex items-center gap-2"
      >
        <Checkbox
          :id="`opt-${opt.id}`"
          :checked="selectedIds.includes(opt.id)"
          @update:checked="(v: boolean) => onToggle(opt.id, v)"
        />
        <Label :for="`opt-${opt.id}`" class="cursor-pointer text-sm">{{ opt.option_text }}</Label>
      </div>
    </div>
  </div>
</template>
