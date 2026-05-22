import { defineStore } from 'pinia'
import type { Course, CourseStatus } from '~~/types/database.types'
import { requireUserId } from '~/shared/lib/require-user'
import { fetchAllCourses } from '../api/fetch-all'
import { createCourse, type CreateCourseInput } from '../api/create'
import { updateCourse, type CoursePatch } from '../api/update'
import { deleteCourse } from '../api/delete'

export const useCoursesStore = defineStore('courses', () => {
  const courses = ref<Course[]>([])
  const loaded = ref(false)

  function getById(id: string): Course | undefined {
    return courses.value.find((c) => c.id === id)
  }

  async function fetchAll(): Promise<void> {
    const client = useSupabaseClient()
    const userId = await requireUserId()
    const result = await fetchAllCourses(client as Parameters<typeof fetchAllCourses>[0], userId)
    courses.value = result
    loaded.value = true
  }

  async function create(input: CreateCourseInput): Promise<Course> {
    const client = useSupabaseClient()
    const userId = await requireUserId()
    const course = await createCourse(client as Parameters<typeof createCourse>[0], userId, input)
    courses.value.unshift(course)
    return course
  }

  async function update(id: string, patch: CoursePatch): Promise<void> {
    const client = useSupabaseClient()
    const updated = await updateCourse(client as Parameters<typeof updateCourse>[0], id, patch)
    const idx = courses.value.findIndex((c) => c.id === id)
    if (idx !== -1) courses.value[idx] = updated
  }

  async function remove(id: string): Promise<void> {
    const client = useSupabaseClient()
    await deleteCourse(client as Parameters<typeof deleteCourse>[0], id)
    courses.value = courses.value.filter((c) => c.id !== id)
  }

  async function setStatus(courseId: string, status: CourseStatus): Promise<void> {
    const client = useSupabaseClient()
    const { data, error } = await client
      .from('courses')
      .update({ status })
      .eq('id', courseId)
      .select()
      .single()
    if (error) throw error
    const idx = courses.value.findIndex((c) => c.id === courseId)
    if (idx !== -1) courses.value[idx] = data as Course
  }

  return { courses, loaded, getById, fetchAll, create, update, remove, setStatus }
})
