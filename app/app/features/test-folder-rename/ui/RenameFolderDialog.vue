<script setup lang="ts">
import { toast } from 'vue-sonner'
import { useFoldersStore, type TestFolder } from '~/entities/test-folder'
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
  folder: TestFolder
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
}>()

const foldersStore = useFoldersStore()

const name = ref(props.folder.name)
const nameError = ref('')
const loading = ref(false)

watch(() => props.open, (v) => {
  if (v) {
    name.value = props.folder.name
    nameError.value = ''
  }
})

async function handleSubmit() {
  nameError.value = ''
  const trimmed = name.value.trim()
  if (!trimmed) {
    nameError.value = 'Название обязательно'
    return
  }
  if (trimmed.length > 120) {
    nameError.value = 'Название не должно превышать 120 символов'
    return
  }

  loading.value = true
  try {
    await foldersStore.rename(props.folder.id, trimmed)
    toast.success('Папка переименована')
    emit('update:open', false)
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Ошибка при переименовании папки')
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <Dialog :open="props.open" @update:open="emit('update:open', $event)">
    <DialogContent class="sm:max-w-sm">
      <DialogHeader>
        <DialogTitle>Переименовать папку</DialogTitle>
      </DialogHeader>

      <form class="flex flex-col gap-4" @submit.prevent="handleSubmit">
        <div class="flex flex-col gap-1.5">
          <Label for="rename-folder-name">Название</Label>
          <Input
            id="rename-folder-name"
            v-model="name"
            :disabled="loading"
            autofocus
          />
          <p v-if="nameError" class="text-destructive text-xs">{{ nameError }}</p>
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
