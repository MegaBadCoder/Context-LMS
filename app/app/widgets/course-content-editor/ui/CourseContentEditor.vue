<script setup lang="ts">
import { toast } from 'vue-sonner'
import { useSectionsStore, SectionRow, type CourseSection } from '~/entities/course-section'
import { useLessonsStore, LessonRow, type Lesson } from '~/entities/lesson'
import { RenameSectionDialog } from '~/features/section-rename'
import { DeleteSectionDialog } from '~/features/section-delete'
import { RenameLessonDialog } from '~/features/lesson-rename'
import { DeleteLessonDialog } from '~/features/lesson-delete'
import { useCourseContentDnd } from '~/features/course-content-dnd'
import { Input } from '~/components/ui/input'

const props = defineProps<{
  courseId: string
}>()

const sectionsStore = useSectionsStore()
const lessonsStore = useLessonsStore()

// DnD refs
const sectionsContainerRef = ref<HTMLElement | null>(null)
const lessonsContainersBySection = ref<Record<string, HTMLElement | null>>({})
useCourseContentDnd({ sectionsContainer: sectionsContainerRef, lessonsContainersBySection }, props.courseId)

// Expanded state per section
const expandedById = ref<Record<string, boolean>>({})

// Inline-add inputs
const newSectionTitle = ref('')
const newLessonTitleBySection = ref<Record<string, string>>({})

// Dialog state — captured refs to avoid unmount race
const sectionToRename = ref<CourseSection | null>(null)
const renameSectionOpen = ref(false)
const sectionToDelete = ref<CourseSection | null>(null)
const deleteSectionOpen = ref(false)
const lessonToRename = ref<Lesson | null>(null)
const renameLessonOpen = ref(false)
const lessonToDelete = ref<Lesson | null>(null)
const deleteLessonOpen = ref(false)

// Computed sections for this course
const sections = computed<CourseSection[]>(() => sectionsStore.sectionsByCourse(props.courseId))

onMounted(async () => {
  await sectionsStore.fetchByCourse(props.courseId)
  const sectionIds = sectionsStore.sectionsByCourse(props.courseId).map((s) => s.id)
  if (sectionIds.length > 0) {
    await lessonsStore.fetchBySectionIds(sectionIds)
  }
  // Default all sections to expanded
  for (const s of sectionsStore.sectionsByCourse(props.courseId)) {
    expandedById.value[s.id] = true
  }
})

// Inline-add handlers
async function onAddSection() {
  const trimmed = newSectionTitle.value.trim()
  if (!trimmed) return
  const newSection = await sectionsStore.create({ courseId: props.courseId, title: trimmed })
  newSectionTitle.value = ''
  expandedById.value[newSection.id] = true
}

async function onAddLesson(sectionId: string) {
  const trimmed = (newLessonTitleBySection.value[sectionId] ?? '').trim()
  if (!trimmed) return
  try {
    await lessonsStore.create({ sectionId, title: trimmed })
    newLessonTitleBySection.value[sectionId] = ''
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Ошибка при создании урока')
  }
}

function onLessonClick(lesson: Lesson) {
  navigateTo(`/studio/courses/${props.courseId}/lessons/${lesson.id}/edit`)
}

// Dialog open handlers — capture entity ref before opening
function openRenameSection(section: CourseSection) {
  sectionToRename.value = section
  renameSectionOpen.value = true
}

function openDeleteSection(section: CourseSection) {
  sectionToDelete.value = section
  deleteSectionOpen.value = true
}

function openRenameLesson(lesson: Lesson) {
  lessonToRename.value = lesson
  renameLessonOpen.value = true
}

function openDeleteLesson(lesson: Lesson) {
  lessonToDelete.value = lesson
  deleteLessonOpen.value = true
}

function onSectionDeleted() {
  sectionToDelete.value = null
}

function onLessonDeleted() {
  lessonToDelete.value = null
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <h2 class="text-xl font-semibold">Содержание курса</h2>

    <!-- Empty state — only after data loaded -->
    <div
      v-if="sections.length === 0 && sectionsStore.loadedCourses.has(props.courseId)"
      class="py-8 text-center text-sm text-muted-foreground"
    >
      У курса нет модулей. Создайте первый.
    </div>

    <!-- Sections list -->
    <div ref="sectionsContainerRef" class="flex flex-col gap-3">
      <div
        v-for="section in sections"
        :key="section.id"
        class="flex flex-col gap-1"
      >
        <!-- Section row -->
        <SectionRow
          :section="section"
          :lessons-count="lessonsStore.lessonsBySection(section.id).length"
          :expanded="expandedById[section.id] ?? true"
          @update:expanded="(v) => (expandedById[section.id] = v)"
          @rename="openRenameSection(section)"
          @delete="openDeleteSection(section)"
        />

        <!-- Lessons (expanded) -->
        <div
          v-if="expandedById[section.id] ?? true"
          :ref="(el) => { if (el) lessonsContainersBySection[section.id] = el as HTMLElement; else delete lessonsContainersBySection[section.id] }"
          :data-section-id="section.id"
          class="ml-6 flex flex-col gap-0.5"
        >
          <LessonRow
            v-for="lesson in lessonsStore.lessonsBySection(section.id)"
            :key="lesson.id"
            :lesson="lesson"
            @edit="onLessonClick(lesson)"
            @rename="openRenameLesson(lesson)"
            @delete="openDeleteLesson(lesson)"
          />

          <!-- Inline-add lesson -->
          <div class="mt-1">
            <Input
              v-model="newLessonTitleBySection[section.id]"
              placeholder="Название нового урока"
              class="h-8 text-sm"
              @keydown.enter="onAddLesson(section.id)"
            />
          </div>
        </div>
      </div>
    </div>

    <!-- Inline-add section -->
    <div>
      <Input
        v-model="newSectionTitle"
        placeholder="Название нового модуля"
        @keydown.enter="onAddSection"
      />
    </div>

    <!-- Dialogs -->
    <RenameSectionDialog
      v-if="sectionToRename"
      v-model:open="renameSectionOpen"
      :section="sectionToRename"
    />

    <DeleteSectionDialog
      v-if="sectionToDelete"
      v-model:open="deleteSectionOpen"
      :section="sectionToDelete"
      :lessons-count="lessonsStore.lessonsBySection(sectionToDelete.id).length"
      @deleted="onSectionDeleted"
    />

    <RenameLessonDialog
      v-if="lessonToRename"
      v-model:open="renameLessonOpen"
      :lesson="lessonToRename"
    />

    <DeleteLessonDialog
      v-if="lessonToDelete"
      v-model:open="deleteLessonOpen"
      :lesson="lessonToDelete"
      @deleted="onLessonDeleted"
    />
  </div>
</template>
