<script setup lang="ts">
import { toast } from 'vue-sonner'
import { useCoursesStore, type Course } from '~/entities/course'
import { slugify } from '~/shared/lib/slugify'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '~/components/ui/dialog'
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'

const props = defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  created: [course: Course]
}>()

const coursesStore = useCoursesStore()

const title = ref('')
const slug = ref('')
const slugTouched = ref(false)
const loading = ref(false)

const titleError = ref('')
const slugError = ref('')

watch(title, (val) => {
  if (!slugTouched.value) {
    slug.value = slugify(val)
  }
})

function onSlugInput() {
  slugTouched.value = true
}

function resetForm() {
  title.value = ''
  slug.value = ''
  slugTouched.value = false
  loading.value = false
  titleError.value = ''
  slugError.value = ''
}

function validate(): boolean {
  titleError.value = ''
  slugError.value = ''

  const trimmedTitle = title.value.trim()
  const trimmedSlug = slug.value.trim()

  if (!trimmedTitle) {
    titleError.value = 'Название обязательно'
    return false
  }
  if (trimmedTitle.length > 200) {
    titleError.value = 'Название не должно превышать 200 символов'
    return false
  }
  if (!trimmedSlug) {
    slugError.value = 'Адрес курса обязателен'
    return false
  }
  if (!/^[a-z0-9-]+$/.test(trimmedSlug)) {
    slugError.value = 'Допустимы только строчные буквы, цифры и дефис'
    return false
  }
  if (trimmedSlug.length > 100) {
    slugError.value = 'Адрес не должен превышать 100 символов'
    return false
  }
  return true
}

async function handleSubmit() {
  if (!validate()) return

  loading.value = true
  try {
    const course = await coursesStore.create({
      title: title.value.trim(),
      slug: slug.value.trim(),
    })
    emit('created', course)
    emit('update:open', false)
    resetForm()
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code
    if (code === '23505') {
      toast.error('Адрес курса уже занят, выберите другой')
    } else {
      toast.error(err instanceof Error ? err.message : 'Ошибка при создании курса')
    }
  } finally {
    loading.value = false
  }
}

function handleOpenChange(value: boolean) {
  if (!value) resetForm()
  emit('update:open', value)
}
</script>

<template>
  <Dialog :open="props.open" @update:open="handleOpenChange">
    <DialogContent class="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>Новый курс</DialogTitle>
        <DialogDescription>Заполните название и адрес курса.</DialogDescription>
      </DialogHeader>

      <form class="flex flex-col gap-4" @submit.prevent="handleSubmit">
        <div class="flex flex-col gap-1.5">
          <Label for="course-title">Название <span class="text-destructive">*</span></Label>
          <Input
            id="course-title"
            v-model="title"
            placeholder="Введите название курса"
            :disabled="loading"
            autofocus
          />
          <p v-if="titleError" class="text-xs text-destructive">{{ titleError }}</p>
        </div>

        <div class="flex flex-col gap-1.5">
          <Label for="course-slug">Адрес курса <span class="text-destructive">*</span></Label>
          <Input
            id="course-slug"
            v-model="slug"
            placeholder="adres-kursa-v-url"
            :disabled="loading"
            @input="onSlugInput"
          />
          <p class="text-xs text-muted-foreground">Адрес курса в URL (только строчные буквы, цифры и дефис)</p>
          <p v-if="slugError" class="text-xs text-destructive">{{ slugError }}</p>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            :disabled="loading"
            @click="handleOpenChange(false)"
          >
            Отмена
          </Button>
          <Button type="submit" :disabled="loading">
            {{ loading ? 'Создание…' : 'Создать' }}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
