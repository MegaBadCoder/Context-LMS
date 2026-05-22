<script setup lang="ts">
import { toast } from 'vue-sonner'
import { ref, computed, onMounted } from 'vue'
import { Eye } from 'lucide-vue-next'
import { useCoursesStore } from '~/entities/course'
import { useSectionsStore } from '~/entities/course-section'
import { useLessonsStore } from '~/entities/lesson'
import type { Lesson } from '~/entities/lesson'
import { useTestsStore } from '~/entities/test'
import { LessonEditor } from '~/widgets/lesson-editor'
import { InsertTestDialog } from '~/features/lesson-insert-test'
import { useTestAssignmentsStore } from '~/entities/test-assignment'
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'
import { Switch } from '~/components/ui/switch'

definePageMeta({ ssr: false })

const route = useRoute()
const courseId = computed(() => route.params.id as string)
const lessonId = computed(() => route.params.lessonId as string)

const coursesStore = useCoursesStore()
const sectionsStore = useSectionsStore()
const lessonsStore = useLessonsStore()
const testAssignmentsStore = useTestAssignmentsStore()
const testsStore = useTestsStore()

const capturedLesson = ref<Lesson | null>(null)
const titleDraft = ref('')
const isPublishedDraft = ref(false)

const insertTestDialogOpen = ref(false)
let insertTestResolver: ((value: { assignmentId: string; gate: boolean } | null) => void) | null = null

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

  if (!sectionsStore.loadedCourses.has(courseId.value)) {
    await sectionsStore.fetchByCourse(courseId.value)
  }

  const sectionIds = sectionsStore.sectionsByCourse(courseId.value).map((s) => s.id)
  const unloadedIds = sectionIds.filter((id) => !lessonsStore.loadedSections.has(id))
  if (unloadedIds.length > 0) {
    await lessonsStore.fetchBySectionIds(unloadedIds)
  }

  const lesson = lessonsStore.lessons.find((l) => l.id === lessonId.value)
  if (!lesson) {
    toast.error('Урок не найден')
    navigateTo(`/studio/courses/${courseId.value}`)
    return
  }

  capturedLesson.value = lesson
  titleDraft.value = lesson.title
  isPublishedDraft.value = lesson.is_published

  // Параллельно загружаем assignments урока и библиотеку тестов автора —
  // TestBlockNodeView подтягивает title теста из useTestsStore при рендере
  // карточек. Без этого fetch'а cold reload показывал 'Тест' placeholder
  // и не рендерил ссылку «Открыть тест в студии».
  await Promise.all([
    testAssignmentsStore.fetchByLesson(lessonId.value),
    testsStore.loaded ? Promise.resolve() : testsStore.fetchAll(),
  ])
})

function handleInsertTest(): Promise<{ assignmentId: string; gate: boolean } | null> {
  return new Promise((resolve) => {
    insertTestResolver = resolve
    insertTestDialogOpen.value = true
  })
}

async function onTestSelected(testId: string) {
  insertTestDialogOpen.value = false
  try {
    const assignment = await testAssignmentsStore.create({
      testId,
      lessonId: lessonId.value,
    })
    insertTestResolver?.({ assignmentId: assignment.id, gate: false })
  } catch (err: unknown) {
    toast.error(err instanceof Error ? err.message : 'Не удалось вставить тест')
    insertTestResolver?.(null)
  }
  insertTestResolver = null
}

function onTestCancelled() {
  insertTestDialogOpen.value = false
  insertTestResolver?.(null)
  insertTestResolver = null
}

async function onTitleBlur() {
  const trimmed = titleDraft.value.trim()
  if (!trimmed) {
    titleDraft.value = capturedLesson.value?.title ?? ''
    return
  }
  if (trimmed === capturedLesson.value?.title) return
  await lessonsStore.rename(lessonId.value, trimmed)
  if (capturedLesson.value) capturedLesson.value.title = trimmed
  toast.success('Название сохранено')
}

async function onPublishToggle(value: boolean) {
  isPublishedDraft.value = value
  try {
    await lessonsStore.togglePublish(lessonId.value, value)
    if (capturedLesson.value) capturedLesson.value.is_published = value
    toast.success(value ? 'Урок опубликован' : 'Урок снят с публикации')
  } catch {
    isPublishedDraft.value = !value
    toast.error('Не удалось изменить статус публикации')
  }
}
</script>

<template>
  <div class="min-h-svh p-6">
    <!-- Header: breadcrumb + title input + publish switch -->
    <div class="mx-auto max-w-3xl mb-6 flex items-center gap-4">
      <NuxtLink
        :to="`/studio/courses/${courseId}`"
        class="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground shrink-0"
      >
        ← К курсу
      </NuxtLink>
      <Input
        v-model="titleDraft"
        placeholder="Название урока"
        class="flex-1 text-lg font-semibold"
        @blur="onTitleBlur"
        @keydown.enter="onTitleBlur"
      />
      <div class="flex items-center gap-3 shrink-0">
        <Button
          variant="outline"
          size="sm"
          as="a"
          :href="`/studio/courses/${courseId}/preview/${lessonId}`"
          target="_blank"
          rel="noopener"
        >
          <Eye class="mr-2 size-4" />
          Просмотр
        </Button>
        <Label for="publish-toggle" class="text-sm">Опубликовать</Label>
        <Switch
          id="publish-toggle"
          :model-value="isPublishedDraft"
          @update:model-value="onPublishToggle"
        />
      </div>
    </div>
    <!-- Editor -->
    <div class="mx-auto max-w-3xl">
      <LessonEditor v-if="capturedLesson" :lesson="capturedLesson" :on-insert-test="handleInsertTest" />
    </div>
  </div>

  <InsertTestDialog
    v-model:open="insertTestDialogOpen"
    @selected="onTestSelected"
    @cancelled="onTestCancelled"
  />
</template>
