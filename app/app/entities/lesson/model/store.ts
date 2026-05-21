import { defineStore } from 'pinia'
import type { Lesson } from '~~/types/database.types'
import { slugify } from '~/shared/lib/slugify'
import { fetchLessonsBySectionIds } from '../api/fetch-by-section-ids'
import { createLesson, type CreateLessonInput } from '../api/create'
import { renameLesson } from '../api/rename'
import { deleteLesson } from '../api/delete'
import { moveAndReorderLessons, type LessonMoveOp } from '../api/move-and-reorder'
import { updateLessonContent } from '../api/update-content'
import { toggleLessonPublish } from '../api/toggle-publish'

export const useLessonsStore = defineStore('lessons', () => {
  const lessons = ref<Lesson[]>([])
  const loadedSections = ref<Set<string>>(new Set())

  function lessonsBySection(sectionId: string): Lesson[] {
    return lessons.value
      .filter((l) => l.section_id === sectionId)
      .sort((a, b) => a.order_index - b.order_index)
  }

  async function fetchBySectionIds(ids: string[]): Promise<void> {
    const client = useSupabaseClient()
    const result = await fetchLessonsBySectionIds(
      client as Parameters<typeof fetchLessonsBySectionIds>[0],
      ids,
    )
    // Remove existing lessons for these sections then merge in fresh data
    lessons.value = lessons.value
      .filter((l) => !ids.includes(l.section_id))
      .concat(result)
    loadedSections.value = new Set([...loadedSections.value, ...ids])
  }

  async function create(input: { sectionId: string; title: string }): Promise<Lesson> {
    const client = useSupabaseClient()
    const existing = lessonsBySection(input.sectionId)
    const orderIndex =
      existing.length > 0 ? Math.max(...existing.map((l) => l.order_index)) + 1 : 0
    const slug = slugify(input.title)
    let lesson: Lesson
    try {
      lesson = await createLesson(
        client as Parameters<typeof createLesson>[0],
        { sectionId: input.sectionId, title: input.title, slug, orderIndex } satisfies CreateLessonInput,
      )
    } catch (err: unknown) {
      const pgError = err as { code?: string }
      if (pgError?.code === '23505') {
        throw new Error('Адрес урока уже занят')
      }
      throw err
    }
    lessons.value.push(lesson)
    return lesson
  }

  async function rename(id: string, title: string): Promise<void> {
    const client = useSupabaseClient()
    const updated = await renameLesson(client as Parameters<typeof renameLesson>[0], id, title)
    const idx = lessons.value.findIndex((l) => l.id === id)
    if (idx !== -1) lessons.value[idx] = updated
  }

  async function remove(id: string): Promise<void> {
    const client = useSupabaseClient()
    await deleteLesson(client as Parameters<typeof deleteLesson>[0], id)
    lessons.value = lessons.value.filter((l) => l.id !== id)
  }

  async function updateContent(id: string, contentJson: unknown): Promise<void> {
    const client = useSupabaseClient()
    const updated = await updateLessonContent(client as Parameters<typeof updateLessonContent>[0], id, contentJson)
    const idx = lessons.value.findIndex((l) => l.id === id)
    if (idx !== -1) lessons.value[idx] = updated
  }

  async function togglePublish(id: string, isPublished: boolean): Promise<void> {
    const client = useSupabaseClient()
    const updated = await toggleLessonPublish(client as Parameters<typeof toggleLessonPublish>[0], id, isPublished)
    const idx = lessons.value.findIndex((l) => l.id === id)
    if (idx !== -1) lessons.value[idx] = updated
  }

  async function moveAndReorder(ops: LessonMoveOp[]): Promise<void> {
    const client = useSupabaseClient()
    // Optimistically update state
    for (const op of ops) {
      const l = lessons.value.find((l) => l.id === op.id)
      if (l) {
        l.section_id = op.sectionId
        l.order_index = op.orderIndex
      }
    }
    await moveAndReorderLessons(client as Parameters<typeof moveAndReorderLessons>[0], ops)
  }

  return {
    lessons,
    loadedSections,
    lessonsBySection,
    fetchBySectionIds,
    create,
    rename,
    remove,
    moveAndReorder,
    updateContent,
    togglePublish,
  }
})
