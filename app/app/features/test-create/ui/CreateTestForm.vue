<script setup lang="ts">
import { toast } from 'vue-sonner'
import { useTestsStore } from '~/entities/test'
import { useFoldersStore } from '~/entities/test-folder'
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'
import { Textarea } from '~/components/ui/textarea'
import { Checkbox } from '~/components/ui/checkbox'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '~/components/ui/select'

const props = defineProps<{
  defaultFolderId: string | null
}>()

const testsStore = useTestsStore()
const foldersStore = useFoldersStore()

const title = ref('')
const description = ref('')
const folderId = ref<string>(props.defaultFolderId ?? '__root__')
const shuffleQuestions = ref(false)
const loading = ref(false)

const titleError = ref('')
const descriptionError = ref('')

async function handleSubmit() {
  titleError.value = ''
  descriptionError.value = ''

  const trimmedTitle = title.value.trim()
  const trimmedDesc = description.value.trim()

  if (!trimmedTitle) {
    titleError.value = 'Название обязательно'
    return
  }
  if (trimmedTitle.length > 200) {
    titleError.value = 'Название не должно превышать 200 символов'
    return
  }
  if (trimmedDesc.length > 2000) {
    descriptionError.value = 'Описание не должно превышать 2000 символов'
    return
  }

  loading.value = true
  try {
    const resolvedFolderId = folderId.value === '__root__' ? null : folderId.value
    const test = await testsStore.create({
      title: trimmedTitle,
      description: trimmedDesc || null,
      folderId: resolvedFolderId,
      shuffleQuestions: shuffleQuestions.value,
    })
    navigateTo('/studio/tests/' + test.id)
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Ошибка при создании теста')
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <form class="flex flex-col gap-5" @submit.prevent="handleSubmit">
    <div class="flex flex-col gap-1.5">
      <Label for="test-title">Название <span class="text-destructive">*</span></Label>
      <Input
        id="test-title"
        v-model="title"
        placeholder="Введите название теста"
        :disabled="loading"
        autofocus
      />
      <p v-if="titleError" class="text-destructive text-xs">{{ titleError }}</p>
    </div>

    <div class="flex flex-col gap-1.5">
      <Label for="test-description">Описание</Label>
      <Textarea
        id="test-description"
        v-model="description"
        placeholder="Краткое описание теста (необязательно)"
        :disabled="loading"
        rows="3"
      />
      <p v-if="descriptionError" class="text-destructive text-xs">{{ descriptionError }}</p>
    </div>

    <div class="flex flex-col gap-1.5">
      <Label for="test-folder">Папка</Label>
      <Select v-model="folderId" :disabled="loading">
        <SelectTrigger id="test-folder">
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

    <div class="flex items-center gap-2">
      <Checkbox
        id="shuffle-questions"
        v-model:checked="shuffleQuestions"
        :disabled="loading"
      />
      <Label for="shuffle-questions" class="cursor-pointer font-normal">
        Перемешивать вопросы
      </Label>
    </div>

    <div class="flex gap-3 justify-end">
      <Button type="button" variant="outline" :disabled="loading" @click="navigateTo('/studio/tests')">
        Отмена
      </Button>
      <Button type="submit" :disabled="loading">
        Создать тест
      </Button>
    </div>
  </form>
</template>
