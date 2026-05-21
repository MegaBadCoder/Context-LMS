<script setup lang="ts">
import { toast } from 'vue-sonner'
import { useSectionsStore, type CourseSection } from '~/entities/course-section'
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
  section: CourseSection
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
}>()

const sectionsStore = useSectionsStore()

const title = ref(props.section.title)
const titleError = ref('')
const loading = ref(false)

watch(() => props.open, (v) => {
  if (v) {
    title.value = props.section.title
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
    await sectionsStore.rename(props.section.id, trimmed)
    toast.success('Модуль переименован')
    emit('update:open', false)
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Ошибка при переименовании модуля')
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <Dialog :open="props.open" @update:open="emit('update:open', $event)">
    <DialogContent class="sm:max-w-sm">
      <DialogHeader>
        <DialogTitle>Переименовать модуль</DialogTitle>
      </DialogHeader>

      <form class="flex flex-col gap-4" @submit.prevent="handleSubmit">
        <div class="flex flex-col gap-1.5">
          <Label for="rename-section-title">Название</Label>
          <Input
            id="rename-section-title"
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
