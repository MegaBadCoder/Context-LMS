<script setup lang="ts">
import { ref } from 'vue'
import { startPreview } from '~/entities/test-attempt'
import { Button } from '~/components/ui/button'
import { Eye } from 'lucide-vue-next'
import { toast } from 'vue-sonner'

const props = defineProps<{ testId: string; variant?: 'default' | 'outline' | 'secondary' | 'ghost' }>()

const user = useSupabaseUser()
const client = useSupabaseClient()
const loading = ref(false)

async function onClick() {
  if (!user.value?.id) return
  loading.value = true
  try {
    const { attemptId } = await startPreview(client as any, user.value.id, props.testId)
    await navigateTo(`/studio/tests/${props.testId}/preview/${attemptId}`)
  } catch (e) {
    toast.error(`Не удалось запустить preview: ${(e as Error).message}`)
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <Button :variant="variant ?? 'outline'" :disabled="loading" @click="onClick">
    <Eye class="size-4" />
    {{ loading ? 'Запускаем…' : 'Preview' }}
  </Button>
</template>
