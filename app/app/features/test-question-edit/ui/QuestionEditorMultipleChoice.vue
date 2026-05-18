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
      <label class="text-sm font-medium">Варианты ответа (несколько правильных)</label>
      <div
        v-for="(option, i) in localQuestion.options"
        :key="option.id ?? i"
        class="flex items-center gap-2"
      >
        <Checkbox
          :id="`opt-${localQuestion.id}-${i}`"
          :checked="option.is_correct"
          @update:checked="(v: boolean) => (option.is_correct = v)"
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
        :disabled="localQuestion.options.length >= 8"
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
import { Checkbox } from '~/components/ui/checkbox'
import type { ChoiceQuestion } from '~/entities/test-question'

const props = defineProps<{
  question: ChoiceQuestion
}>()

const localQuestion = reactive<ChoiceQuestion>(props.question as ChoiceQuestion)

function removeOption(index: number) {
  localQuestion.options.splice(index, 1)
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
