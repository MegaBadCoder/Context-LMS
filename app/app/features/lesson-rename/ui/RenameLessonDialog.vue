<script setup lang="ts">
import { toast } from 'vue-sonner'
import { useLessonsStore, type Lesson } from '~/entities/lesson'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '~/components/ui/dialog'
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'

const props = defineProps<{
  open: boolean
  lesson: Lesson
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
}>()

const lessonsStore = useLessonsStore()

const title = ref(props.lesson.title)
const titleError = ref('')
const loading = ref(false)

watch(() => props.open, (v) => {
  if (v) {
    title.value = props.lesson.title
    titleError.value = ''
  }
})

async function handleSubmit() {
  titleError.value = ''
  const trimmed = title.value.trim()
  if (!trimmed) {
    titleError.value = 'Название обязательно'
    return
  }
  if (trimmed.length > 200) {
    titleError.value = 'Название не должно превышать 200 символов'
    return
  }

  loading.value = true
  try {
    await lessonsStore.rename(props.lesson.id, trimmed)
    toast.success('Урок переименован')
    emit('update:open', false)
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Ошибка при переименовании урока')
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <Dialog :open="props.open" @update:open="emit('update:open', $event)">
    <DialogContent class="sm:max-w-sm">
      <DialogHeader>
        <DialogTitle>Переименовать урок</DialogTitle>
      </DialogHeader>

      <form class="flex flex-col gap-4" @submit.prevent="handleSubmit">
        <div class="flex flex-col gap-1.5">
          <Label for="rename-lesson-title">Название</Label>
          <Input
            id="rename-lesson-title"
            v-model="title"
            :disabled="loading"
            autofocus
          />
          <p v-if="titleError" class="text-destructive text-xs">{{ titleError }}</p>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" :disabled="loading" @click="emit('update:open', false)">
            Отмена
          </Button>
          <Button type="submit" :disabled="loading">
            Сохранить
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
