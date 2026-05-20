<script setup lang="ts">
import { toast } from 'vue-sonner'
import { useCoursesStore, type Course } from '~/entities/course'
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
  course: Course
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  deleted: []
}>()

const coursesStore = useCoursesStore()
const loading = ref(false)

async function handleConfirm() {
  loading.value = true
  try {
    await coursesStore.remove(props.course.id)
    toast.success('Курс удалён')
    emit('deleted')
    emit('update:open', false)
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Ошибка при удалении курса')
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <AlertDialog :open="props.open" @update:open="emit('update:open', $event)">
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Удалить курс?</AlertDialogTitle>
        <AlertDialogDescription>
          Удалить курс «{{ props.course.title }}»? Это действие необратимо. Связанные модули, уроки
          и привязки тестов будут удалены каскадно.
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
