import { defineStore } from 'pinia'
import type { CourseSection } from '~~/types/database.types'
import { fetchSectionsByCourse } from '../api/fetch-by-course'
import { createSection, type CreateSectionInput } from '../api/create'
import { renameSection } from '../api/rename'
import { updateSection, type SectionPatch } from '../api/update'
import { deleteSection } from '../api/delete'
import { reorderSections } from '../api/reorder'

export const useSectionsStore = defineStore('course-sections', () => {
  const sections = ref<CourseSection[]>([])
  const loadedCourses = ref<Set<string>>(new Set())

  function sectionsByCourse(courseId: string): CourseSection[] {
    return sections.value
      .filter((s) => s.course_id === courseId)
      .sort((a, b) => a.order_index - b.order_index)
  }

  async function fetchByCourse(courseId: string): Promise<void> {
    const client = useSupabaseClient()
    const result = await fetchSectionsByCourse(
      client as Parameters<typeof fetchSectionsByCourse>[0],
      courseId,
    )
    // Remove existing sections for this course then merge in fresh data
    sections.value = sections.value.filter((s) => s.course_id !== courseId).concat(result)
    loadedCourses.value = new Set([...loadedCourses.value, courseId])
  }

  async function create(input: { courseId: string; title: string }): Promise<CourseSection> {
    const client = useSupabaseClient()
    const existing = sectionsByCourse(input.courseId)
    const orderIndex =
      existing.length > 0 ? Math.max(...existing.map((s) => s.order_index)) + 1 : 0
    const section = await createSection(
      client as Parameters<typeof createSection>[0],
      { courseId: input.courseId, title: input.title, orderIndex } satisfies CreateSectionInput,
    )
    sections.value.push(section)
    return section
  }

  async function rename(id: string, title: string): Promise<void> {
    const client = useSupabaseClient()
    const updated = await renameSection(client as Parameters<typeof renameSection>[0], id, title)
    const idx = sections.value.findIndex((s) => s.id === id)
    if (idx !== -1) sections.value[idx] = updated
  }

  async function remove(id: string): Promise<void> {
    const client = useSupabaseClient()
    await deleteSection(client as Parameters<typeof deleteSection>[0], id)
    sections.value = sections.value.filter((s) => s.id !== id)
  }

  async function reorder(courseId: string, orderedIds: string[]): Promise<void> {
    const client = useSupabaseClient()
    const items = orderedIds.map((id, idx) => ({ id, orderIndex: idx }))
    // Optimistically update state
    for (const { id, orderIndex } of items) {
      const s = sections.value.find((s) => s.id === id)
      if (s) s.order_index = orderIndex
    }
    await reorderSections(client as Parameters<typeof reorderSections>[0], items)
  }

  async function applyPatch(id: string, patch: SectionPatch): Promise<void> {
    const client = useSupabaseClient()
    const updated = await updateSection(client as Parameters<typeof updateSection>[0], id, patch)
    const idx = sections.value.findIndex((s) => s.id === id)
    if (idx !== -1) sections.value[idx] = updated
  }

  return {
    sections,
    loadedCourses,
    sectionsByCourse,
    fetchByCourse,
    create,
    rename,
    remove,
    reorder,
    applyPatch,
  }
})
