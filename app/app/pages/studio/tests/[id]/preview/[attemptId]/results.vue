<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { TestResults } from '~/widgets/test-results'
import { fetchAttemptForResults, type ResultsPayload } from '~/entities/test-attempt'

definePageMeta({ ssr: false })

const route = useRoute()
const testId = computed(() => route.params.id as string)
const attemptId = computed(() => route.params.attemptId as string)

const payload = ref<ResultsPayload | null>(null)
const loading = ref(true)

onMounted(async () => {
  try {
    const p = await fetchAttemptForResults(attemptId.value)
    if (!p.attempt.finished_at) {
      await navigateTo(
        `/studio/tests/${testId.value}/preview/${attemptId.value}`,
        { replace: true },
      )
      return
    }
    payload.value = p
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <div v-if="payload" class="min-h-svh p-6">
    <TestResults :payload="payload" />
  </div>
  <div v-else-if="loading" class="p-6 text-muted-foreground">Загрузка…</div>
  <div v-else class="p-6 text-destructive">Не удалось загрузить результаты.</div>
</template>
