<script setup lang="ts">
import { toast } from 'vue-sonner'
import { useLessonsStore, type Lesson } from '~/entities/lesson'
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
  lesson: Lesson
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  deleted: []
}>()

const lessonsStore = useLessonsStore()
const loading = ref(false)

async function handleConfirm() {
  loading.value = true
  try {
    await lessonsStore.remove(props.lesson.id)
    toast.success('Урок удалён')
    emit('deleted')
    emit('update:open', false)
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Ошибка при удалении урока')
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <AlertDialog :open="props.open" @update:open="emit('update:open', $event)">
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Удалить урок?</AlertDialogTitle>
        <AlertDialogDescription>
          Удалить урок «{{ props.lesson.title }}»? Это действие необратимо.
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
