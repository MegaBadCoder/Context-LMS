<template>
  <div class="space-y-4">
    <!-- Question text -->
    <div class="space-y-2">
      <label class="text-sm font-medium">Текст вопроса</label>
      <Textarea
        v-model="localQuestion.question_text"
        placeholder="Введите текст вопроса…"
        rows="3"
      />
    </div>

    <!-- Options -->
    <div class="space-y-2">
      <label class="text-sm font-medium">Варианты ответа</label>
      <div
        v-for="(option, i) in localQuestion.options"
        :key="option.id ?? i"
        class="flex items-center gap-2"
      >
        <input
          type="radio"
          :name="`correct-${localQuestion.id}`"
          :checked="option.is_correct"
          class="h-4 w-4 accent-primary"
          @change="setCorrect(i)"
        />
        <Input
          v-model="option.option_text"
          :placeholder="`Вариант ${i + 1}`"
          class="flex-1"
        />
        <Button
          variant="ghost"
          size="icon"
          class="h-8 w-8 shrink-0"
          :disabled="localQuestion.options.length <= 2"
          @click="removeOption(i)"
        >
          <X class="h-4 w-4" />
        </Button>
      </div>
      <Button
        variant="outline"
        size="sm"
        :disabled="localQuestion.options.length >= 6"
        @click="addOption"
      >
        + Добавить вариант
      </Button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { reactive } from 'vue'
import { X } from 'lucide-vue-next'
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import { Textarea } from '~/components/ui/textarea'
import type { ChoiceQuestion } from '~/entities/test-question'

const props = defineProps<{
  question: ChoiceQuestion
}>()

const emit = defineEmits<{
  'update:question': [ChoiceQuestion]
}>()

// Deep-reactive local copy — parent passed already-cloned question
const localQuestion = reactive<ChoiceQuestion>(props.question as ChoiceQuestion)

function setCorrect(index: number) {
  localQuestion.options.forEach((o, i) => {
    o.is_correct = i === index
  })
}

function removeOption(index: number) {
  const removed = localQuestion.options.splice(index, 1)
  // If we removed the correct one, make the first option correct
  const removedItem = removed[0]
  const firstOption = localQuestion.options[0]
  if (removedItem?.is_correct && firstOption) {
    firstOption.is_correct = true
  }
}

function addOption() {
  localQuestion.options.push({
    id: crypto.randomUUID(),
    question_id: localQuestion.id,
    option_text: '',
    is_correct: false,
    order_index: localQuestion.options.length,
  })
}
</script>
