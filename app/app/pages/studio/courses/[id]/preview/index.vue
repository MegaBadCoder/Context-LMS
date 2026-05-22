<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useCoursesStore } from '~/entities/course'
import { useSectionsStore } from '~/entities/course-section'
import { useLessonsStore } from '~/entities/lesson'

definePageMeta({ ssr: false })

const route = useRoute()
const courseId = computed(() => route.params.id as string)

const coursesStore = useCoursesStore()
const sectionsStore = useSectionsStore()
const lessonsStore = useLessonsStore()

const noLessons = ref(false)

onMounted(async () => {
  try {
    if (!coursesStore.loaded) {
      await coursesStore.fetchAll()
    }

    if (!sectionsStore.loadedCourses.has(courseId.value)) {
      await sectionsStore.fetchByCourse(courseId.value)
    }

    const sections = sectionsStore.sectionsByCourse(courseId.value)
    if (sections.length === 0) {
      noLessons.value = true
      return
    }

    const sectionIds = sections.map((s) => s.id)
    const unloadedIds = sectionIds.filter((id) => !lessonsStore.loadedSections.has(id))
    if (unloadedIds.length > 0) {
      await lessonsStore.fetchBySectionIds(unloadedIds)
    }

    // Find first lesson: first section by order_index, first lesson by order_index
    let firstLessonId: string | null = null
    for (const section of sections) {
      const sectionLessons = lessonsStore.lessonsBySection(section.id)
      const firstLesson = sectionLessons[0]
      if (firstLesson) {
        firstLessonId = firstLesson.id
        break
      }
    }

    if (!firstLessonId) {
      noLessons.value = true
      return
    }

    await navigateTo(`/studio/courses/${courseId.value}/preview/${firstLessonId}`, {
      replace: true,
    })
  } catch {
    noLessons.value = true
  }
})
</script>

<template>
  <div v-if="noLessons" class="flex flex-col items-center justify-center min-h-screen gap-4 p-6">
    <p class="text-muted-foreground text-center">
      В курсе нет уроков. Сначала добавьте хотя бы один урок.
    </p>
    <NuxtLink
      :to="`/studio/courses/${courseId}`"
      class="text-sm text-muted-foreground hover:text-foreground"
    >
      ← Назад в редактор курса
    </NuxtLink>
  </div>
</template>
