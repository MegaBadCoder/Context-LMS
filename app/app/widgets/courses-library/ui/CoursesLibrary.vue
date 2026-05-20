<script setup lang="ts">
import { Plus } from 'lucide-vue-next'
import { useCoursesStore, CourseCard, type Course } from '~/entities/course'
import { CreateCourseDialog } from '~/features/course-create'
import { DeleteCourseDialog } from '~/features/course-delete'
import { Button } from '~/components/ui/button'

const coursesStore = useCoursesStore()

// Dialog state
const createOpen = ref(false)
const courseToDelete = ref<Course | null>(null)
const deleteOpen = ref(false)

onMounted(() => coursesStore.fetchAll())

function onCreated(course: Course) {
  navigateTo('/studio/courses/' + course.id)
}

function onEdit(course: Course) {
  navigateTo('/studio/courses/' + course.id)
}

function onDelete(course: Course) {
  courseToDelete.value = course
  deleteOpen.value = true
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <!-- Header -->
    <div class="flex items-center justify-between">
      <h1 class="text-2xl font-semibold">Курсы</h1>
      <Button @click="createOpen = true">
        <Plus class="mr-2 size-4" />
        Новый курс
      </Button>
    </div>

    <!-- Empty state — показываем только после завершения fetchAll, иначе
         у пользователя с курсами мелькает «нет курсов» до загрузки. -->
    <div
      v-if="coursesStore.loaded && coursesStore.courses.length === 0"
      class="flex flex-col items-center justify-center py-16 text-muted-foreground"
    >
      <p class="text-sm">У вас пока нет курсов. Создайте первый.</p>
    </div>

    <!-- Course grid -->
    <div
      v-else-if="coursesStore.courses.length > 0"
      class="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-4"
    >
      <CourseCard
        v-for="course in coursesStore.courses"
        :key="course.id"
        :course="course"
        @edit="onEdit(course)"
        @delete="onDelete(course)"
      />
    </div>

    <!-- Create dialog -->
    <CreateCourseDialog v-model:open="createOpen" @created="onCreated" />

    <!-- Delete dialog -->
    <DeleteCourseDialog
      v-if="courseToDelete"
      v-model:open="deleteOpen"
      :course="courseToDelete"
      @deleted="courseToDelete = null"
    />
  </div>
</template>
