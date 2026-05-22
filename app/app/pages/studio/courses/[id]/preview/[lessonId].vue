<script setup lang="ts">
import { computed, ref, onMounted, watch } from 'vue'
import { useCoursesStore } from '~/entities/course'
import { useSectionsStore } from '~/entities/course-section'
import { useLessonsStore } from '~/entities/lesson'
import type { Lesson } from '~/entities/lesson'
import { useTestAssignmentsStore } from '~/entities/test-assignment'
import { useTestsStore } from '~/entities/test'
import { LessonViewer } from '~/widgets/lesson-viewer'

definePageMeta({ ssr: false })

const route = useRoute()
const courseId = computed(() => route.params.id as string)
const lessonId = computed(() => route.params.lessonId as string)

const coursesStore = useCoursesStore()
const sectionsStore = useSectionsStore()
const lessonsStore = useLessonsStore()
const testAssignmentsStore = useTestAssignmentsStore()
const testsStore = useTestsStore()

const currentLesson = ref<Lesson | null>(null)
const lessonNotFound = ref(false)

async function loadCourseData(): Promise<void> {
  if (!coursesStore.loaded) {
    await coursesStore.fetchAll()
  }

  if (!sectionsStore.loadedCourses.has(courseId.value)) {
    await sectionsStore.fetchByCourse(courseId.value)
  }

  const sectionIds = sectionsStore.sectionsByCourse(courseId.value).map((s) => s.id)
  const unloadedIds = sectionIds.filter((id) => !lessonsStore.loadedSections.has(id))
  if (unloadedIds.length > 0) {
    await lessonsStore.fetchBySectionIds(unloadedIds)
  }
}

async function loadLessonData(id: string): Promise<void> {
  await Promise.all([
    testAssignmentsStore.fetchByLesson(id),
    testsStore.loaded ? Promise.resolve() : testsStore.fetchAll(),
  ])

  const lesson = lessonsStore.lessons.find((l) => l.id === id)
  if (!lesson) {
    lessonNotFound.value = true
    currentLesson.value = null
    return
  }

  lessonNotFound.value = false
  currentLesson.value = lesson
}

onMounted(async () => {
  try {
    await loadCourseData()
    await loadLessonData(lessonId.value)
  } catch {
    lessonNotFound.value = true
  }
})

watch(lessonId, async (newId) => {
  lessonNotFound.value = false
  currentLesson.value = null
  try {
    await loadLessonData(newId)
  } catch {
    lessonNotFound.value = true
  }
})

const course = computed(() => coursesStore.getById(courseId.value))
const sections = computed(() => sectionsStore.sectionsByCourse(courseId.value))
</script>

<template>
  <div class="grid grid-cols-1 md:grid-cols-[280px_1fr] min-h-screen">
    <!-- Sidebar -->
    <aside class="border-r p-4 bg-background overflow-y-auto">
      <!-- Header: course title + back link -->
      <div class="mb-4">
        <NuxtLink
          :to="`/studio/courses/${courseId}`"
          class="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-2"
        >
          ← Назад в редактор
        </NuxtLink>
        <h2 v-if="course" class="font-semibold text-base leading-tight truncate">
          {{ course.title }}
        </h2>
      </div>

      <!-- Sections + lessons -->
      <nav class="space-y-2">
        <details
          v-for="section in sections"
          :key="section.id"
          open
          class="group"
        >
          <summary class="cursor-pointer select-none text-sm font-medium text-foreground py-1 px-2 rounded hover:bg-muted list-none flex items-center gap-1">
            <span class="transition-transform group-open:rotate-90 inline-block">▶</span>
            {{ section.title }}
          </summary>
          <ul class="mt-1 ml-4 space-y-0.5">
            <li
              v-for="lesson in lessonsStore.lessonsBySection(section.id)"
              :key="lesson.id"
            >
              <NuxtLink
                :to="`/studio/courses/${courseId}/preview/${lesson.id}`"
                class="block text-sm py-1 px-2 rounded truncate"
                :class="
                  lesson.id === lessonId
                    ? 'bg-accent text-accent-foreground font-medium'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                "
              >
                {{ lesson.title }}
              </NuxtLink>
            </li>
          </ul>
        </details>
      </nav>
    </aside>

    <!-- Main content -->
    <main class="p-6 max-w-3xl mx-auto w-full">
      <!-- Lesson not found -->
      <div v-if="lessonNotFound" class="flex flex-col gap-4">
        <p class="text-muted-foreground">Урок не найден.</p>
        <NuxtLink
          :to="`/studio/courses/${courseId}`"
          class="text-sm text-muted-foreground hover:text-foreground"
        >
          ← Назад в редактор курса
        </NuxtLink>
      </div>

      <!-- Lesson viewer -->
      <template v-else-if="currentLesson">
        <header class="mb-6">
          <h1 class="text-3xl font-bold">{{ currentLesson.title }}</h1>
        </header>
        <LessonViewer :lesson="currentLesson" />
      </template>
    </main>
  </div>
</template>
