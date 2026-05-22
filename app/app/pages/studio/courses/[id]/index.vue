<script setup lang="ts">
import { toast } from 'vue-sonner'
import { Eye, Pencil, Trash2 } from 'lucide-vue-next'
import { useCoursesStore, type Course } from '~/entities/course'
import { DeleteCourseDialog } from '~/features/course-delete'
import { CourseContentEditor } from '~/widgets/course-content-editor'
import { slugify } from '~/shared/lib/slugify'
import { extractId } from '~/shared/lib/require-user'
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'
import { Textarea } from '~/components/ui/textarea'
import { Badge } from '~/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '~/components/ui/select'

definePageMeta({ ssr: false })

const supabase = useSupabaseClient()
const user = useSupabaseUser()
const coursesStore = useCoursesStore()

const courseId = computed(() => useRoute().params.id as string)

// Form refs
const title = ref('')
const slug = ref('')
const slugTouched = ref(false)
const description = ref('')
const coverImage = ref<string | null>(null)
const status = ref<'draft' | 'published' | 'archived'>('draft')
const category = ref('')

// UI state
const loading = ref(false)
const publishLoading = ref(false)
const coverFileInput = ref<HTMLInputElement | null>(null)
const deleteOpen = ref(false)

// Watch title → auto-fill slug while not touched
watch(title, (val) => {
  if (!slugTouched.value) {
    slug.value = slugify(val)
  }
})

function onSlugInput() {
  slugTouched.value = true
}

onMounted(async () => {
  if (!coursesStore.loaded) {
    await coursesStore.fetchAll()
  }
  const course = coursesStore.getById(courseId.value)
  if (!course) {
    toast.error('Курс не найден')
    navigateTo('/studio/courses')
    return
  }
  // Init form from course
  title.value = course.title
  slug.value = course.slug
  slugTouched.value = true // slug already set — don't overwrite on title watch
  description.value = course.description ?? ''
  coverImage.value = course.cover_image
  status.value = course.status
  category.value = course.category ?? ''
})

// Cover upload

function pickCover() {
  coverFileInput.value?.click()
}

async function handleCoverUpload(file: File) {
  if (!file.type.startsWith('image/')) {
    toast.error('Нужен файл изображения')
    return
  }
  if (file.size > 10 * 1024 * 1024) {
    toast.error('Слишком большой файл (максимум 10 МБ)')
    return
  }

  // @nuxtjs/supabase v2 кладёт JWT payload в useSupabaseUser — id находится в `sub`,
  // а не в `id`. До этого фикса cover upload молча падал в guard ниже.
  const authUid = extractId(user.value)
  if (!authUid) {
    toast.error('Не авторизован')
    return
  }

  const path = `${authUid}/${courseId.value}`
  const { error: uploadError } = await supabase.storage
    .from('course-covers')
    .upload(path, file, { upsert: true, contentType: file.type })
  if (uploadError) {
    toast.error(`Загрузка не удалась: ${uploadError.message}`)
    return
  }

  const { data: publicData } = supabase.storage.from('course-covers').getPublicUrl(path)
  const publicUrl = `${publicData.publicUrl}?v=${Date.now()}`

  await coursesStore.update(courseId.value, { cover_image: publicUrl })
  coverImage.value = publicUrl
  toast.success('Обложка обновлена')
}

function onCoverFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (file) handleCoverUpload(file)
  // reset so same file can be re-uploaded
  input.value = ''
}

// Publish toggle

const currentCourseStatus = computed(() => coursesStore.getById(courseId.value)?.status ?? status.value)

async function handleTogglePublish() {
  const course = coursesStore.getById(courseId.value)
  if (!course) return

  const isPublishing = course.status !== 'published'

  if (isPublishing) {
    // Guard 1: author must have a slug in user_profiles
    const authUid = extractId(user.value)
    if (!authUid) {
      toast.error('Не авторизован')
      return
    }
    const { data: profileData } = await supabase
      .from('user_profiles')
      .select('slug')
      .eq('user_id', authUid)
      .single()
    if (!profileData?.slug) {
      toast.error('Сначала задайте slug в профиле для публичной ссылки')
      return
    }

    // Guard 2: course must have at least one published lesson
    const { count } = await supabase
      .from('lessons')
      .select('id', { count: 'exact', head: true })
      .eq('is_published', true)
      .in('section_id', (
        await supabase.from('course_sections').select('id').eq('course_id', courseId.value)
      ).data?.map((s: { id: string }) => s.id) ?? [])
    if ((count ?? 0) < 1) {
      toast.error('Опубликуйте хотя бы один урок перед публикацией курса')
      return
    }
  }

  publishLoading.value = true
  try {
    const newStatus = isPublishing ? 'published' : 'draft'
    await coursesStore.setStatus(courseId.value, newStatus)
    status.value = newStatus
    toast.success(isPublishing ? 'Курс опубликован' : 'Курс снят с публикации')
  } catch (err: unknown) {
    toast.error('Не удалось изменить статус' + (err instanceof Error ? `: ${err.message}` : ''))
  } finally {
    publishLoading.value = false
  }
}

// Save

async function handleSave() {
  const trimmedTitle = title.value.trim()
  const trimmedSlug = slug.value.trim()

  if (!trimmedTitle) {
    toast.error('Название обязательно')
    return
  }
  if (trimmedTitle.length > 200) {
    toast.error('Название не должно превышать 200 символов')
    return
  }
  if (!trimmedSlug) {
    toast.error('Адрес курса обязателен')
    return
  }
  if (!/^[a-z0-9-]+$/.test(trimmedSlug)) {
    toast.error('Адрес: допустимы только строчные буквы, цифры и дефис')
    return
  }
  if (trimmedSlug.length > 100) {
    toast.error('Адрес не должен превышать 100 символов')
    return
  }

  loading.value = true
  try {
    await coursesStore.update(courseId.value, {
      title: trimmedTitle,
      slug: trimmedSlug,
      description: description.value.trim() || null,
      status: status.value,
      category: category.value.trim() || null,
    })
    toast.success('Сохранено')
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code
    if (code === '23505') {
      toast.error('Адрес курса уже занят, выберите другой')
    } else {
      toast.error(err instanceof Error ? err.message : 'Ошибка при сохранении')
    }
  } finally {
    loading.value = false
  }
}

function onDeleted() {
  navigateTo('/studio/courses')
}

// Captured copy для DeleteCourseDialog. Не делаем computed на coursesStore — после
// remove() store очищает курс, computed становится undefined, и Vue размонтирует
// диалог в тот же микротик с emit('deleted') → onDeleted не успевает запустить
// navigateTo. Локальный ref остаётся валидным до закрытия диалога.
const courseForDelete = ref<Course | null>(null)
function openDeleteDialog() {
  const current = coursesStore.getById(courseId.value)
  if (!current) return
  courseForDelete.value = current
  deleteOpen.value = true
}
</script>

<template>
  <div class="min-h-svh p-6">
    <!-- Header -->
    <div class="mb-6 flex items-center justify-between">
      <div class="flex items-center gap-3">
        <NuxtLink
          to="/studio/courses"
          class="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          ← Курсы
        </NuxtLink>
        <span class="text-muted-foreground">/</span>
        <span class="text-sm font-medium">{{ title || 'Курс' }}</span>
      </div>
      <div class="flex items-center gap-2">
        <Badge :variant="currentCourseStatus === 'published' ? 'default' : 'secondary'">
          {{ currentCourseStatus === 'published' ? 'Опубликован' : currentCourseStatus === 'archived' ? 'Архив' : 'Черновик' }}
        </Badge>
        <Button
          variant="outline"
          size="sm"
          as="a"
          :href="`/studio/courses/${courseId}/preview`"
          target="_blank"
          rel="noopener"
        >
          <Eye class="mr-2 size-4" />
          Просмотр
        </Button>
        <Button
          variant="outline"
          size="sm"
          :disabled="publishLoading"
          @click="handleTogglePublish"
        >
          {{ currentCourseStatus === 'published' ? 'Снять с публикации' : 'Опубликовать' }}
        </Button>
        <Button
          variant="destructive"
          size="sm"
          @click="openDeleteDialog"
        >
          <Trash2 class="mr-2 size-4" />
          Удалить курс
        </Button>
      </div>
    </div>

    <div class="mx-auto max-w-2xl flex flex-col gap-6">
      <!-- Cover image -->
      <div class="relative aspect-video w-full overflow-hidden rounded-lg bg-muted">
        <img
          v-if="coverImage"
          :src="coverImage"
          alt="Обложка курса"
          class="size-full object-cover"
        />
        <div
          v-else
          class="flex size-full items-center justify-center text-muted-foreground"
        >
          <span class="text-sm">Нет обложки</span>
        </div>

        <!-- Cover upload overlay -->
        <Button
          type="button"
          variant="secondary"
          size="sm"
          class="absolute bottom-3 right-3 opacity-80 hover:opacity-100"
          @click="pickCover"
        >
          <Pencil class="mr-2 size-4" />
          Изменить обложку
        </Button>

        <!-- Hidden file input -->
        <input
          ref="coverFileInput"
          type="file"
          accept="image/*"
          class="hidden"
          @change="onCoverFileChange"
        />
      </div>

      <!-- Main form -->
      <form class="flex flex-col gap-5" @submit.prevent="handleSave">
        <!-- Title -->
        <div class="flex flex-col gap-1.5">
          <Label for="course-title">Название <span class="text-destructive">*</span></Label>
          <Input
            id="course-title"
            v-model="title"
            placeholder="Введите название курса"
            :disabled="loading"
          />
        </div>

        <!-- Slug -->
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
        </div>

        <!-- Description -->
        <div class="flex flex-col gap-1.5">
          <Label for="course-description">Описание</Label>
          <Textarea
            id="course-description"
            v-model="description"
            placeholder="Краткое описание курса"
            :disabled="loading"
            rows="4"
          />
        </div>

        <!-- Status -->
        <div class="flex flex-col gap-1.5">
          <Label for="course-status">Статус</Label>
          <Select v-model="status" :disabled="loading">
            <SelectTrigger id="course-status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="draft">Черновик</SelectItem>
              <SelectItem value="published">Опубликован</SelectItem>
              <SelectItem value="archived">Архив</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <!-- Category -->
        <div class="flex flex-col gap-1.5">
          <Label for="course-category">Категория</Label>
          <Input
            id="course-category"
            v-model="category"
            placeholder="Например: программирование"
            :disabled="loading"
          />
        </div>

        <div class="flex justify-end">
          <Button type="submit" :disabled="loading">
            {{ loading ? 'Сохранение…' : 'Сохранить' }}
          </Button>
        </div>
      </form>

      <!-- Course content editor -->
      <CourseContentEditor :course-id="courseId" />
    </div>

    <!-- Delete dialog -->
    <DeleteCourseDialog
      v-if="courseForDelete"
      v-model:open="deleteOpen"
      :course="courseForDelete"
      @deleted="onDeleted"
    />
  </div>
</template>
