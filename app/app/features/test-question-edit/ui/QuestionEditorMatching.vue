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

    <!-- Pairs -->
    <div class="space-y-2">
      <div class="grid grid-cols-2 gap-2 text-sm font-medium text-muted-foreground">
        <span>Левая часть (вопрос)</span>
        <span>Правая часть (ответ)</span>
      </div>
      <div
        v-for="(pair, i) in localQuestion.pairs"
        :key="pair.id ?? i"
        class="flex items-center gap-2"
      >
        <Input
          v-model="pair.prompt_text"
          :placeholder="`Элемент ${i + 1}`"
          class="flex-1"
        />
        <Input
          v-model="pair.match_text"
          :placeholder="`Соответствие ${i + 1}`"
          class="flex-1"
        />
        <Button
          variant="ghost"
          size="icon"
          class="h-8 w-8 shrink-0"
          :disabled="localQuestion.pairs.length <= 2"
          @click="removePair(i)"
        >
          <X class="h-4 w-4" />
        </Button>
      </div>
      <Button
        variant="outline"
        size="sm"
        :disabled="localQuestion.pairs.length >= 8"
        @click="addPair"
      >
        + Добавить пару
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
import type { MatchingQuestion } from '~/entities/test-question'

const props = defineProps<{
  question: MatchingQuestion
}>()

const localQuestion = reactive<MatchingQuestion>(props.question as MatchingQuestion)

function removePair(index: number) {
  localQuestion.pairs.splice(index, 1)
}

function addPair() {
  localQuestion.pairs.push({
    id: crypto.randomUUID(),
    question_id: localQuestion.id,
    prompt_text: '',
    match_text: '',
    order_index: localQuestion.pairs.length,
  })
}
</script>
