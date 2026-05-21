<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { NodeViewWrapper } from '@tiptap/vue-3'
import type { NodeViewProps } from '@tiptap/vue-3'
import { useTestAssignmentsStore } from '~/entities/test-assignment'
import { useTestsStore } from '~/entities/test'
import { Switch } from '~/components/ui/switch'
import { Button } from '~/components/ui/button'
import { Card, CardContent } from '~/components/ui/card'
import { Popover, PopoverContent, PopoverTrigger } from '~/components/ui/popover'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '~/components/ui/select'
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'
import { Trash2, Settings, ExternalLink } from 'lucide-vue-next'
import { toast } from 'vue-sonner'
import type { TestShowAnswersMode } from '~~/types/database.types'

const props = defineProps<NodeViewProps>()

const testsStore = useTestsStore()
const testAssignmentsStore = useTestAssignmentsStore()

const assignmentId = computed(() => props.node.attrs.assignment_id)
const gate = computed(() => Boolean(props.node.attrs.gate))

const assignment = computed(() => testAssignmentsStore.assignmentById(assignmentId.value))
const test = computed(() =>
  assignment.value ? testsStore.tests.find((t) => t.id === assignment.value!.test_id) : undefined,
)

function onToggleGate(value: boolean) {
  props.updateAttributes({ gate: value })
}

// Draft refs для popover — синхронизируются с assignment через watch.
const draftPassingScore = ref<string>('70')
const draftMaxAttempts = ref<string>('')
const draftShowCorrectAnswers = ref<TestShowAnswersMode>('after_pass')

// Init draft когда assignment loaded или меняется.
watch(
  assignment,
  (a) => {
    if (a) {
      draftPassingScore.value = String(a.passing_score)
      draftMaxAttempts.value = a.max_attempts === null ? '' : String(a.max_attempts)
      draftShowCorrectAnswers.value = a.show_correct_answers
    }
  },
  { immediate: true },
)

async function saveSettings(): Promise<void> {
  if (!assignment.value) return
  const passingScore = Number(draftPassingScore.value)
  if (!Number.isFinite(passingScore) || passingScore < 0 || passingScore > 100) {
    toast.error('Проходной балл — число от 0 до 100')
    return
  }
  const maxAttemptsRaw = draftMaxAttempts.value.trim()
  let maxAttempts: number | null
  if (maxAttemptsRaw === '') {
    maxAttempts = null
  } else {
    const parsed = Number(maxAttemptsRaw)
    if (!Number.isFinite(parsed) || parsed < 1) {
      toast.error('Максимум попыток — целое число ≥1 или пусто')
      return
    }
    maxAttempts = Math.floor(parsed)
  }
  try {
    await testAssignmentsStore.update(assignment.value.id, {
      passing_score: passingScore,
      max_attempts: maxAttempts,
      show_correct_answers: draftShowCorrectAnswers.value,
    })
    toast.success('Настройки сохранены')
  } catch (err: unknown) {
    toast.error(err instanceof Error ? err.message : 'Не удалось сохранить настройки')
  }
}
</script>

<template>
  <NodeViewWrapper class="my-3" data-type="test-block">
    <Card>
      <CardContent class="p-4">
        <div class="flex items-start justify-between gap-3">
          <div class="flex-1 min-w-0">
            <div class="font-semibold truncate">{{ test?.title ?? 'Тест' }}</div>
            <div class="text-sm text-muted-foreground mt-1">
              Проходной балл: {{ assignment?.passing_score ?? 70 }}%
            </div>
          </div>
          <div class="flex items-center gap-1 shrink-0">
            <Popover>
              <PopoverTrigger as-child>
                <Button variant="ghost" size="icon-sm" aria-label="Настройки теста">
                  <Settings class="size-4" />
                </Button>
              </PopoverTrigger>
              <PopoverContent class="w-80" align="end">
                <div class="flex flex-col gap-3">
                  <h3 class="text-sm font-semibold">Настройки теста</h3>
                  <div class="flex flex-col gap-1.5">
                    <Label for="passing-score">Проходной балл (%)</Label>
                    <Input
                      id="passing-score"
                      v-model="draftPassingScore"
                      type="number"
                      min="0"
                      max="100"
                      @blur="saveSettings"
                    />
                  </div>
                  <div class="flex flex-col gap-1.5">
                    <Label for="max-attempts">Максимум попыток</Label>
                    <Input
                      id="max-attempts"
                      v-model="draftMaxAttempts"
                      type="number"
                      min="1"
                      placeholder="Без ограничений"
                      @blur="saveSettings"
                    />
                  </div>
                  <div class="flex flex-col gap-1.5">
                    <Label for="show-correct">Показывать правильные ответы</Label>
                    <Select v-model="draftShowCorrectAnswers" @update:model-value="saveSettings">
                      <SelectTrigger id="show-correct">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="never">Никогда</SelectItem>
                        <SelectItem value="after_pass">После сдачи</SelectItem>
                        <SelectItem value="after_each_attempt">После каждой попытки</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </PopoverContent>
            </Popover>
            <a
              v-if="test"
              :href="`/studio/tests/${test.id}`"
              target="_blank"
              rel="noopener"
              class="inline-flex items-center justify-center h-8 w-8 rounded-md hover:bg-accent"
              aria-label="Открыть тест в студии"
            >
              <ExternalLink class="size-4" />
            </a>
            <Button
              variant="ghost"
              size="icon-sm"
              class="text-destructive hover:text-destructive"
              aria-label="Удалить тест из урока"
              @click="props.deleteNode"
            >
              <Trash2 class="size-4" />
            </Button>
          </div>
        </div>
        <div class="flex items-center gap-2 mt-3 pt-3 border-t">
          <Switch :model-value="gate" id="gate-toggle" @update:model-value="onToggleGate" />
          <label for="gate-toggle" class="text-sm cursor-pointer select-none">
            Блокировать контент ниже до сдачи теста
          </label>
        </div>
      </CardContent>
    </Card>
  </NodeViewWrapper>
</template>
