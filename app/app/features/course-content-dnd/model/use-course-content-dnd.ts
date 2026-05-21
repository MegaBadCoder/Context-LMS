import { toast } from 'vue-sonner'
import { onUnmounted, watch } from 'vue'
import type { Ref } from 'vue'
import { useTypedSortable } from '~/shared/lib/sortable'
import { useSectionsStore } from '~/entities/course-section'
import { useLessonsStore } from '~/entities/lesson'
import type { LessonMoveOp } from '~/entities/lesson'

export function useCourseContentDnd(
  refs: {
    sectionsContainer: Ref<HTMLElement | null>
    lessonsContainersBySection: Ref<Record<string, HTMLElement | null>>
  },
  courseId: string,
) {
  const sectionsStore = useSectionsStore()
  const lessonsStore = useLessonsStore()

  // ── Sections sortable ────────────────────────────────────────────────────────

  const sections = computed(() => sectionsStore.sectionsByCourse(courseId))

  const sectionsHandle = useTypedSortable(refs.sectionsContainer, sections, {
    group: 'sections',
    animation: 150,
    onEnd: async (evt) => {
      const raw = evt as unknown as { oldIndex?: number; newIndex?: number }
      const oldIndex = raw.oldIndex
      const newIndex = raw.newIndex
      if (oldIndex === undefined || newIndex === undefined) return
      if (oldIndex === newIndex) return

      try {
        const snapshot = [...sections.value]
        const [moved] = snapshot.splice(oldIndex, 1)
        if (moved === undefined) return
        snapshot.splice(newIndex, 0, moved)
        const orderedIds = snapshot.map((s) => s.id)
        await sectionsStore.reorder(courseId, orderedIds)
      } catch (err) {
        console.error('[useCourseContentDnd] sections reorder failed', err)
        toast.error('Не удалось сохранить порядок модулей')
      }
    },
  })

  // ── Lessons sortable per section ────────────────────────────────────────────

  const mountedSectionIds = new Set<string>()
  const lessonHandles: Array<{ stop: () => void }> = []

  function mountLessonsForSection(sectionId: string, el: HTMLElement) {
    if (mountedSectionIds.has(sectionId)) return
    mountedSectionIds.add(sectionId)

    const lessonItems = computed(() => lessonsStore.lessonsBySection(sectionId))
    const elRef = ref(el) as Ref<HTMLElement | null>

    const handle = useTypedSortable(elRef, lessonItems, {
      group: 'lessons',
      animation: 150,
      onEnd: async (evt) => {
        const raw = evt as unknown as {
          oldIndex?: number
          newIndex?: number
          from?: HTMLElement
          to?: HTMLElement
          item?: HTMLElement
        }
        const oldIndex = raw.oldIndex
        const newIndex = raw.newIndex
        if (oldIndex === undefined || newIndex === undefined) return

        const fromEl = raw.from
        const toEl = raw.to
        const sourceSectionId = fromEl?.getAttribute('data-section-id')
        const targetSectionId = toEl?.getAttribute('data-section-id')

        if (!sourceSectionId || !targetSectionId) return

        try {
          if (sourceSectionId === targetSectionId) {
            // ── Same-section reorder ──
            const snapshot = [...lessonsStore.lessonsBySection(sourceSectionId)]
            const [moved] = snapshot.splice(oldIndex, 1)
            if (moved === undefined) return
            snapshot.splice(newIndex, 0, moved)
            const ops: LessonMoveOp[] = snapshot.map((l, idx) => ({
              id: l.id,
              sectionId: sourceSectionId,
              orderIndex: idx,
            }))
            await lessonsStore.moveAndReorder(ops)
          } else {
            // ── Cross-section move ──
            const movedLessonId = raw.item?.getAttribute('data-lesson-id')
            if (!movedLessonId) return

            const targetLessons = [...lessonsStore.lessonsBySection(targetSectionId)]
            // The moved lesson may already be gone from source list in DOM but
            // the store still has it in sourceSection — build target list by inserting it.
            const movedLesson = lessonsStore.lessonsBySection(sourceSectionId).find(
              (l) => l.id === movedLessonId,
            ) ?? lessonsStore.lessonsBySection(targetSectionId).find(
              (l) => l.id === movedLessonId,
            )
            if (!movedLesson) return

            // Remove from target snapshot if Sortable already moved it there
            const filteredTarget = targetLessons.filter((l) => l.id !== movedLessonId)
            filteredTarget.splice(newIndex, 0, movedLesson)
            const targetOps: LessonMoveOp[] = filteredTarget.map((l, idx) => ({
              id: l.id,
              sectionId: targetSectionId,
              orderIndex: idx,
            }))

            const sourceLessons = lessonsStore.lessonsBySection(sourceSectionId).filter(
              (l) => l.id !== movedLessonId,
            )
            const sourceOps: LessonMoveOp[] = sourceLessons.map((l, idx) => ({
              id: l.id,
              sectionId: sourceSectionId,
              orderIndex: idx,
            }))

            await lessonsStore.moveAndReorder([...targetOps, ...sourceOps])
          }
        } catch (err) {
          console.error('[useCourseContentDnd] lessons move failed', err)
          toast.error('Не удалось сохранить порядок уроков')
        }
      },
    })

    lessonHandles.push(handle)
  }

  // Watch for new section containers becoming available
  watch(
    () => ({ ...refs.lessonsContainersBySection.value }),
    (containers) => {
      for (const [sectionId, el] of Object.entries(containers)) {
        if (el && !mountedSectionIds.has(sectionId)) {
          mountLessonsForSection(sectionId, el)
        }
      }
    },
    { deep: true },
  )

  onUnmounted(() => {
    sectionsHandle.stop()
    for (const h of lessonHandles) {
      h.stop()
    }
  })
}
