<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { TestTaking } from '~/widgets/test-taking'
import { fetchAttemptForTaking, type TakingPayload } from '~/entities/test-attempt'
import { useQuestionsStore } from '~/entities/test-question'

definePageMeta({ ssr: false })

const route = useRoute()
const testId = computed(() => route.params.id as string)
const attemptId = computed(() => route.params.attemptId as string)

const payload = ref<TakingPayload | null>(null)
const loading = ref(true)

onMounted(async () => {
  try {
    const p = await fetchAttemptForTaking(attemptId.value)
    if (p.attempt.finished_at) {
      await navigateTo(
        `/studio/tests/${testId.value}/preview/${attemptId.value}/results`,
        { replace: true },
      )
      return
    }
    // Full questions (with match_text) must be in the store BEFORE we mount
    // TestTaking — QuestionMatching reads candidates synchronously in onMounted.
    await useQuestionsStore().fetchForTest(testId.value)
    payload.value = p
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <div v-if="payload" class="min-h-svh p-6">
    <TestTaking :payload="payload" />
  </div>
  <div v-else-if="loading" class="p-6 text-muted-foreground">Загрузка…</div>
  <div v-else class="p-6 text-destructive">Не удалось загрузить попытку.</div>
</template>
