<script setup lang="ts">
import { TestEditor } from '~/widgets/test-editor'
import { QuestionEditorDialog } from '~/widgets/question-editor'
import { useTestsStore } from '~/entities/test'
import { useQuestionsStore } from '~/entities/test-question'

definePageMeta({ ssr: false })

const route = useRoute()
const testId = computed(() => route.params.id as string)

const testsStore = useTestsStore()
const questionsStore = useQuestionsStore()

const test = computed(() => testsStore.tests.find((t) => t.id === testId.value) ?? null)

const editingQuestionId = ref<string | null>(null)

const editingQuestion = computed(() => {
  if (!editingQuestionId.value) return null
  return questionsStore.byTest[testId.value]?.find((q) => q.id === editingQuestionId.value) ?? null
})

const open = computed({
  get: () => editingQuestionId.value !== null,
  set: (v) => {
    if (!v) editingQuestionId.value = null
  },
})

onMounted(async () => {
  if (testsStore.tests.length === 0) await testsStore.fetchAll()
  await questionsStore.fetchForTest(testId.value)
})
</script>

<template>
  <div v-if="test" class="min-h-svh p-6">
    <TestEditor :test="test" v-model:editingQuestionId="editingQuestionId" />
    <QuestionEditorDialog :question="editingQuestion" v-model:open="open" />
  </div>
  <div v-else class="p-6">Загрузка…</div>
</template>
