<script setup lang="ts">
import { toast } from 'vue-sonner'
import { useTestsStore, type Test } from '~/entities/test'
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from '~/components/ui/alert-dialog'

const props = defineProps<{
  open: boolean
  test: Test
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
}>()

const testsStore = useTestsStore()
const loading = ref(false)

async function handleConfirm() {
  loading.value = true
  try {
    await testsStore.remove(props.test.id)
    toast.success('Тест удалён')
    emit('update:open', false)
  } catch (err) {
    if (err instanceof Error && err.message === 'TEST_HAS_ACTIVE_ATTEMPTS') {
      toast.error('У теста есть незавершённые попытки прохождения — удаление невозможно.')
    } else {
      toast.error(err instanceof Error ? err.message : 'Ошибка при удалении теста')
    }
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <AlertDialog :open="props.open" @update:open="emit('update:open', $event)">
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Удалить тест?</AlertDialogTitle>
        <AlertDialogDescription>
          Удалить тест «{{ props.test.title }}»? Это действие необратимо.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel :disabled="loading" @click="emit('update:open', false)">
          Отмена
        </AlertDialogCancel>
        <AlertDialogAction
          :disabled="loading"
          class="bg-destructive hover:bg-destructive/90"
          @click="handleConfirm"
        >
          Удалить
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
</template>
