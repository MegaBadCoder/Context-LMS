<script setup lang="ts">
import { toast } from 'vue-sonner'
import { useSectionsStore, type CourseSection } from '~/entities/course-section'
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
  section: CourseSection
  lessonsCount: number
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  deleted: []
}>()

const sectionsStore = useSectionsStore()
const loading = ref(false)

async function handleConfirm() {
  loading.value = true
  try {
    await sectionsStore.remove(props.section.id)
    toast.success('Модуль удалён')
    emit('deleted')
    emit('update:open', false)
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Ошибка при удалении модуля')
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <AlertDialog :open="props.open" @update:open="emit('update:open', $event)">
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Удалить модуль?</AlertDialogTitle>
        <AlertDialogDescription v-if="props.lessonsCount > 0">
          Удалить модуль «{{ props.section.title }}» со всеми уроками внутри ({{ props.lessonsCount }})? Это действие необратимо.
        </AlertDialogDescription>
        <AlertDialogDescription v-else>
          Удалить модуль «{{ props.section.title }}»? Это действие необратимо.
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
