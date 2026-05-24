<script setup lang="ts">
import { computed, ref, onMounted, watch } from 'vue'
import { toast } from 'vue-sonner'
import { CheckCircle, Circle } from 'lucide-vue-next'
import { useCourseEnrollmentsStore } from '~/entities/course-enrollment'
import { useCoursesStore } from '~/entities/course'
import { useSectionsStore } from '~/entities/course-section'
import { useLessonsStore } from '~/entities/lesson'
import type { Lesson } from '~/entities/lesson'
import { useTestAssignmentsStore } from '~/entities/test-assignment'
import { useTestsStore } from '~/entities/test'
import { useLessonProgressStore } from '~/entities/lesson-progress'
import { useAttemptPassedStore } from '~/entities/test-attempt'
import { LessonViewer } from '~/widgets/lesson-viewer'
import { Button } from '~/components/ui/button'
import { Badge } from '~/components/ui/badge'

definePageMeta({ ssr: false })

const route = useRoute()
const courseId = computed(() => route.params.courseId as string)
const lessonId = computed(() => route.params.lessonId as string)

const enrollmentsStore = useCourseEnrollmentsStore()
const coursesStore = useCoursesStore()
const sectionsStore = useSectionsStore()
const lessonsStore = useLessonsStore()
const testAssignmentsStore = useTestAssignmentsStore()
const testsStore = useTestsStore()
const lessonProgressStore = useLessonProgressStore()
const passedStore = useAttemptPassedStore()

const currentLesson = ref<Lesson | null>(null)
const lessonNotFound = ref(false)
const completing = ref(false)

const gateState = ref<{ hasGates: boolean; allPassed: boolean }>({ hasGates: false, allPassed: true })

function onGateState(state: { hasGates: boolean; allPassed: boolean }): void {
  gateState.value = state
}

async function loadCourseData(): Promise<void> {
  // Verify enrollment
  await enrollmentsStore.fetchForCourse(courseId.value)
  const enrollment = enrollmentsStore.byCourse[courseId.value]

  if (!enrollment) {
    toast.error('Вы не записаны на этот курс')
    await navigateTo('/learn', { replace: true })
    return
  }

  await Promise.all([
    coursesStore.loaded ? Promise.resolve() : coursesStore.fetchAll(),
    sectionsStore.loadedCourses.has(courseId.value)
      ? Promise.resolve()
      : sectionsStore.fetchByCourse(courseId.value),
  ])

  const sectionIds = sectionsStore.sectionsByCourse(courseId.value).map((s) => s.id)
  const unloadedIds = sectionIds.filter((id) => !lessonsStore.loadedSections.has(id))
  if (unloadedIds.length > 0) {
    await lessonsStore.fetchBySectionIds(unloadedIds)
  }

  await lessonProgressStore.fetchByEnrollment(enrollment.id)
}

async function loadLessonData(id: string): Promise<void> {
  await Promise.all([
    testAssignmentsStore.fetchByLesson(id),
    testsStore.loaded ? Promise.resolve() : testsStore.fetchAll(),
  ])

  const lesson = lessonsStore.lessons.find((l) => l.id === id)
  if (!lesson || !lesson.is_published) {
    lessonNotFound.value = true
    currentLesson.value = null
    return
  }

  lessonNotFound.value = false
  currentLesson.value = lesson
}

async function startLessonAndFetchPassed(lessonId: string): Promise<void> {
  const enr = enrollmentsStore.byCourse[courseId.value]
  if (!enr) return

  const lessonAssignments = testAssignmentsStore.assignments.filter(
    (a) => a.lesson_id === lessonId,
  )
  const assignmentIds = lessonAssignments.map((a) => a.id)
  const passingScoreById: Record<string, number> = {}
  for (const a of lessonAssignments) {
    passingScoreById[a.id] = a.passing_score
  }

  await Promise.all([
    lessonProgressStore.startLesson({ enrollmentId: enr.id, lessonId }),
    passedStore.fetchPassed({ enrollmentId: enr.id, assignmentIds, passingScoreById }),
  ])
}

async function checkCourseCompletion(): Promise<void> {
  const enr = enrollment.value
  if (!enr) return
  // Forward-only: if already completed, do nothing
  if (enr.status === 'completed') return

  const allPublished = sections.value.flatMap((s) =>
    lessonsStore.lessonsBySection(s.id).filter((l) => l.is_published),
  )
  if (allPublished.length === 0) return

  const allDone = allPublished.every(
    (l) => lessonProgressStore.statusFor(enr.id, l.id) === 'completed',
  )
  if (allDone) {
    await enrollmentsStore.setStatus(enr.id, 'completed')
    toast.success('Курс пройден! 🎉')
  }
}

onMounted(async () => {
  try {
    await loadCourseData()
    await loadLessonData(lessonId.value)
    await startLessonAndFetchPassed(lessonId.value)
  } catch {
    lessonNotFound.value = true
  }
})

watch(lessonId, async (newId) => {
  lessonNotFound.value = false
  currentLesson.value = null
  gateState.value = { hasGates: false, allPassed: true }

  const enr = enrollmentsStore.byCourse[courseId.value]
  if (enr) {
    // Update last lesson in background (fire-and-forget is acceptable per design)
    enrollmentsStore.setLastLesson(enr.id, newId).catch(() => {})
  }

  try {
    await loadLessonData(newId)
    await startLessonAndFetchPassed(newId)
  } catch {
    lessonNotFound.value = true
  }
})

watch(gateState, async (s) => {
  if (!s.hasGates || !s.allPassed || !enrollment.value || !currentLesson.value) return
  if (lessonProgressStore.isCompleted(enrollment.value.id, currentLesson.value.id)) return
  await lessonProgressStore.complete({ enrollmentId: enrollment.value.id, lessonId: currentLesson.value.id })
  await checkCourseCompletion()
})

const course = computed(() => coursesStore.getById(courseId.value))
const sections = computed(() => sectionsStore.sectionsByCourse(courseId.value))

const enrollment = computed(() => enrollmentsStore.byCourse[courseId.value])

function publishedLessonsForSection(sectionId: string): Lesson[] {
  return lessonsStore.lessonsBySection(sectionId).filter((l) => l.is_published)
}

async function onComplete(): Promise<void> {
  const enr = enrollment.value
  const lesson = currentLesson.value
  if (!enr || !lesson) return

  completing.value = true
  try {
    await lessonProgressStore.complete({ enrollmentId: enr.id, lessonId: lesson.id })
    toast.success('Урок завершён')
    await checkCourseCompletion()
  } finally {
    completing.value = false
  }
}
</script>

<template>
  <div class="grid grid-cols-1 md:grid-cols-[280px_1fr] min-h-screen">
    <!-- Sidebar -->
    <aside class="border-r p-4 bg-background overflow-y-auto">
      <!-- Header: back link + course title -->
      <div class="mb-4">
        <NuxtLink
          to="/learn"
          class="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-2"
        >
          ← Назад в моё обучение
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
              v-for="lesson in publishedLessonsForSection(section.id)"
              :key="lesson.id"
            >
              <NuxtLink
                :to="`/learn/${courseId}/${lesson.id}`"
                class="flex items-center gap-1.5 text-sm py-1 px-2 rounded truncate"
                :class="
                  lesson.id === lessonId
                    ? 'bg-accent text-accent-foreground font-medium'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                "
              >
                <CheckCircle
                  v-if="enrollment && lessonProgressStore.isCompleted(enrollment.id, lesson.id)"
                  class="h-3.5 w-3.5 shrink-0 text-green-500"
                />
                <Circle
                  v-else-if="enrollment && lessonProgressStore.statusFor(enrollment.id, lesson.id) === 'in_progress'"
                  class="h-3.5 w-3.5 shrink-0 text-blue-500"
                />
                <span class="truncate">{{ lesson.title }}</span>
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
        <p class="text-muted-foreground">Урок не найден или недоступен.</p>
        <NuxtLink
          to="/learn"
          class="text-sm text-muted-foreground hover:text-foreground"
        >
          ← Назад в моё обучение
        </NuxtLink>
      </div>

      <!-- Loading -->
      <div v-else-if="!currentLesson" class="text-muted-foreground">
        Загрузка урока...
      </div>

      <!-- Lesson viewer -->
      <template v-else>
        <header class="mb-6">
          <h1 class="text-3xl font-bold">{{ currentLesson.title }}</h1>
        </header>

        <LessonViewer
          :lesson="currentLesson"
          mode="real"
          :enrollment-id="enrollment?.id ?? null"
          @update:gate-state="onGateState"
        />

        <!-- Complete button / completed badge -->
        <div class="mt-8 flex items-center gap-4">
          <template v-if="enrollment && lessonProgressStore.isCompleted(enrollment.id, currentLesson.id)">
            <Badge variant="outline" class="text-green-600 border-green-600">Урок завершён</Badge>
            <Button disabled>Завершить урок</Button>
          </template>
          <template v-else-if="!gateState.hasGates">
            <Button :disabled="completing" @click="onComplete">Завершить урок</Button>
          </template>
        </div>
      </template>
    </main>
  </div>
</template>
