<script setup lang="ts">
import { onMounted, computed } from 'vue'
import { toast } from 'vue-sonner'
import { useCourseEnrollmentsStore } from '~/entities/course-enrollment'
import { useSectionsStore } from '~/entities/course-section'
import { useLessonsStore } from '~/entities/lesson'

definePageMeta({ ssr: false })

const route = useRoute()
const courseId = route.params.courseId as string

const enrollmentsStore = useCourseEnrollmentsStore()
const sectionsStore = useSectionsStore()
const lessonsStore = useLessonsStore()

const noLessons = ref(false)

onMounted(async () => {
  // Verify enrollment
  await enrollmentsStore.fetchForCourse(courseId)
  const enrollment = enrollmentsStore.byCourse[courseId]

  if (!enrollment) {
    toast.error('Вы не записаны на этот курс')
    await navigateTo('/learn', { replace: true })
    return
  }

  // Fetch sections
  if (!sectionsStore.loadedCourses.has(courseId)) {
    await sectionsStore.fetchByCourse(courseId)
  }

  const sections = sectionsStore.sectionsByCourse(courseId)

  // Fetch lessons for sections
  const sectionIds = sections.map((s) => s.id)
  const unloadedIds = sectionIds.filter((id) => !lessonsStore.loadedSections.has(id))
  if (unloadedIds.length > 0) {
    await lessonsStore.fetchBySectionIds(unloadedIds)
  }

  // Get all published lessons ordered by section.order_index then lesson.order_index
  const allPublishedLessons = sections.flatMap((section) =>
    lessonsStore
      .lessonsBySection(section.id)
      .filter((l) => l.is_published)
  )

  if (allPublishedLessons.length === 0) {
    noLessons.value = true
    return
  }

  // Pick last_lesson_id if still valid, otherwise first published lesson
  let targetLessonId: string | null = null
  const lastLessonId = enrollment.last_lesson_id
  if (lastLessonId && allPublishedLessons.some((l) => l.id === lastLessonId)) {
    targetLessonId = lastLessonId
  } else {
    targetLessonId = allPublishedLessons[0]!.id
  }

  await navigateTo(`/learn/${courseId}/${targetLessonId}`, { replace: true })
})
</script>

<template>
  <div class="container mx-auto px-4 py-16 text-center">
    <template v-if="noLessons">
      <p class="text-muted-foreground mb-4">В курсе пока нет уроков.</p>
      <NuxtLink to="/learn" class="text-sm text-muted-foreground hover:text-foreground underline">
        ← Назад в моё обучение
      </NuxtLink>
    </template>
    <template v-else>
      <p class="text-muted-foreground">Загрузка...</p>
    </template>
  </div>
</template>
