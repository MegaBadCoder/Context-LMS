<script setup lang="ts">
import { toast } from 'vue-sonner'
import { useFoldersStore } from '~/entities/test-folder'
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '~/components/ui/select'

const props = defineProps<{
  open: boolean
  defaultParentId: string | null
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
}>()

const foldersStore = useFoldersStore()

const name = ref('')
const parentFolderId = ref<string>(props.defaultParentId ?? '__root__')
const nameError = ref('')
const loading = ref(false)

watch(() => props.open, (v) => {
  if (v) {
    name.value = ''
    nameError.value = ''
    parentFolderId.value = props.defaultParentId ?? '__root__'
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
    const resolvedParent = parentFolderId.value === '__root__' ? null : parentFolderId.value
    await foldersStore.create(trimmed, resolvedParent)
    toast.success('Папка создана')
    emit('update:open', false)
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Ошибка при создании папки')
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <Dialog :open="props.open" @update:open="emit('update:open', $event)">
    <DialogContent class="sm:max-w-sm">
      <DialogHeader>
        <DialogTitle>Новая папка</DialogTitle>
      </DialogHeader>

      <form class="flex flex-col gap-4" @submit.prevent="handleSubmit">
        <div class="flex flex-col gap-1.5">
          <Label for="folder-name">Название</Label>
          <Input
            id="folder-name"
            v-model="name"
            placeholder="Введите название папки"
            :disabled="loading"
            autofocus
          />
          <p v-if="nameError" class="text-destructive text-xs">{{ nameError }}</p>
        </div>

        <div class="flex flex-col gap-1.5">
          <Label for="folder-parent">Родительская папка</Label>
          <Select v-model="parentFolderId" :disabled="loading">
            <SelectTrigger id="folder-parent">
              <SelectValue placeholder="В корне" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__root__">В корне</SelectItem>
              <SelectItem
                v-for="folder in foldersStore.folders"
                :key="folder.id"
                :value="folder.id"
              >
                {{ folder.name }}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" :disabled="loading" @click="emit('update:open', false)">
            Отмена
          </Button>
          <Button type="submit" :disabled="loading">
            Создать
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
