<script setup lang="ts">
import { ref, computed, inject } from 'vue'
import { NodeViewWrapper } from '@tiptap/vue-3'
import type { NodeViewProps } from '@tiptap/vue-3'
import { useTestAssignmentsStore } from '~/entities/test-assignment'
import { useTestsStore } from '~/entities/test'
import {
  startPreview,
  startReal,
  fetchAttemptForTaking,
  fetchAttemptForResults,
  submitAttempt,
  useAttemptDraftStore,
  useAttemptPassedStore,
  type TakingPayload,
} from '~/entities/test-attempt'
import { useQuestionsStore } from '~/entities/test-question'
import { Card, CardContent } from '~/components/ui/card'
import { Badge } from '~/components/ui/badge'
import { Button } from '~/components/ui/button'
import InlineTestTaking from './InlineTestTaking.vue'

const props = defineProps<NodeViewProps>()

const { mode, enrollmentId } = inject('lessonViewerContext', {
  mode: ref<'preview' | 'real'>('preview'),
  enrollmentId: ref<string | null>(null),
})

const testAssignmentsStore = useTestAssignmentsStore()
const testsStore = useTestsStore()
const questionsStore = useQuestionsStore()
const draftStore = useAttemptDraftStore()
const passedStore = useAttemptPassedStore()

// State machine: idle → taking → result
const state = ref<'idle' | 'taking' | 'result'>('idle')
const attemptId = ref<string | null>(null)
const attemptPayload = ref<TakingPayload | null>(null)
const resultPercent = ref<number | null>(null)
const loading = ref(false)
const error = ref<string | null>(null)

const assignment = computed(() =>
  testAssignmentsStore.assignmentById(props.node.attrs.assignment_id as string),
)
const test = computed(() =>
  assignment.value ? testsStore.tests.find((t) => t.id === assignment.value!.test_id) : undefined,
)
const passed = computed(() =>
  resultPercent.value !== null && assignment.value
    ? resultPercent.value >= assignment.value.passing_score
    : false,
)

// Invariant I2: preview → NULL FKs via startPreview
// Invariant I real-mode: real → both FKs via startReal (programmer error if null)
async function startAttempt() {
  if (!test.value) return
  loading.value = true
  error.value = null
  try {
    let id: string
    if (mode.value === 'real') {
      if (!assignment.value || !enrollmentId.value) {
        throw new Error('Real mode requires assignmentId and enrollmentId')
      }
      const result = await startReal({
        testId: test.value.id,
        assignmentId: assignment.value.id,
        enrollmentId: enrollmentId.value,
      })
      id = result.attemptId
    } else {
      const result = await startPreview(test.value.id)
      id = result.attemptId
    }
    attemptId.value = id
    attemptPayload.value = await fetchAttemptForTaking(id)
    // questionsStore.byTest[testId] is the snapshot source for submitAttempt and
    // QuestionMatching's option pool — pre-fill before mounting InlineTestTaking.
    await questionsStore.fetchForTest(test.value.id)
    state.value = 'taking'
  } catch (err: unknown) {
    error.value = err instanceof Error ? err.message : 'Не удалось начать тест'
  } finally {
    loading.value = false
  }
}

// Invariant I3: no course_enrollments / lesson_progress writes
// Invariant I4: no max_attempts check — retry always allowed in preview
async function onSubmit() {
  if (!attemptId.value || !test.value) return
  // Pattern from features/test-preview-submit/model/use-submit.ts
  const snapshot = (questionsStore.byTest[test.value.id] ?? []).filter((q) => q.is_active)
  const responses = draftStore.getAll(attemptId.value)
  await submitAttempt(attemptId.value, snapshot, responses)
  draftStore.clear(attemptId.value)
  const result = await fetchAttemptForResults(attemptId.value)
  resultPercent.value = result.attempt.percentage ?? 0
  if (
    mode.value === 'real' &&
    enrollmentId.value &&
    assignment.value &&
    resultPercent.value !== null &&
    resultPercent.value >= assignment.value.passing_score
  ) {
    passedStore.markPassed(enrollmentId.value, assignment.value.id)
  }
  state.value = 'result'
}

async function retry() {
  resultPercent.value = null
  attemptPayload.value = null
  attemptId.value = null
  await startAttempt()
}
</script>

<template>
  <NodeViewWrapper data-type="test-block" class="my-3">
    <Card>
      <CardContent class="p-4">
        <!-- Orphan assignment: assignment or test not found -->
        <template v-if="!assignment || !test">
          <p class="text-sm text-muted-foreground">Тест недоступен</p>
          <Button disabled size="sm" class="mt-2">Начать тест</Button>
        </template>

        <!-- idle: show test info + start button -->
        <template v-else-if="state === 'idle'">
          <div class="space-y-2">
            <div class="font-semibold">{{ test.title }}</div>
            <Badge variant="secondary">
              Проходной балл: {{ assignment.passing_score }}%
            </Badge>
            <div v-if="error" class="text-sm text-destructive">{{ error }}</div>
            <div class="pt-2">
              <Button size="sm" :disabled="loading" @click="startAttempt">
                {{ loading ? 'Загрузка…' : 'Начать тест' }}
              </Button>
            </div>
          </div>
        </template>

        <!-- taking: inline test taker -->
        <template v-else-if="state === 'taking' && attemptPayload && attemptId">
          <div class="mb-3 font-semibold">{{ test.title }}</div>
          <InlineTestTaking
            :attempt-id="attemptId"
            :payload="attemptPayload"
            :on-submit="onSubmit"
          />
        </template>

        <!-- result: show score -->
        <template v-else-if="state === 'result'">
          <div class="space-y-3">
            <div class="font-semibold">{{ test.title }}</div>
            <div class="flex items-center gap-2">
              <span class="text-2xl font-bold">{{ Math.round(resultPercent ?? 0) }}%</span>
              <Badge :variant="passed ? 'default' : 'destructive'">
                {{ passed ? 'Сдано' : 'Не сдано' }}
              </Badge>
            </div>
            <p class="text-sm text-muted-foreground">
              Проходной балл: {{ assignment.passing_score }}%
            </p>
            <Button size="sm" variant="outline" @click="retry">
              Пройти ещё раз
            </Button>
          </div>
        </template>
      </CardContent>
    </Card>
  </NodeViewWrapper>
</template>
