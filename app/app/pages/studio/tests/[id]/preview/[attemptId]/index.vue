<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { TestTaking } from '~/widgets/test-taking'
import { fetchAttemptForTaking, type TakingPayload } from '~/entities/test-attempt'
import { useQuestionsStore } from '~/entities/test-question'

definePageMeta({ ssr: false })

const route = useRoute()
const testId = computed(() => route.params.id as string)
const attemptId = computed(() => route.params.attemptId as string)
const client = useSupabaseClient()
const user = useSupabaseUser()

const payload = ref<TakingPayload | null>(null)
const loading = ref(true)

onMounted(async () => {
  try {
    const userId = user.value?.id
    if (!userId) throw new Error('Пользователь не авторизован')
    const p = await fetchAttemptForTaking(client as any, attemptId.value, userId)
    if (p.attempt.finished_at) {
      await navigateTo(
        `/studio/tests/${testId.value}/preview/${attemptId.value}/results`,
        { replace: true },
      )
      return
    }
    payload.value = p
    // Also load full questions for matching widget (Invariant 4 workaround for preview)
    await useQuestionsStore().fetchForTest(testId.value)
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
