<script setup lang="ts">
import type { Database } from '~~/types/database.types'
import { useSectionsStore } from '~/entities/course-section/model/store'
import { useLessonsStore } from '~/entities/lesson/model/store'
import { useCourseEnrollmentsStore } from '~/entities/course-enrollment/model/store'
import { Button } from '~/components/ui/button'
import { Avatar, AvatarImage, AvatarFallback } from '~/components/ui/avatar'

definePageMeta({ ssr: true })

const route = useRoute()
const authorSlug = route.params.authorSlug as string
const courseSlug = route.params.slug as string

const client = useSupabaseClient<Database>()

// Используем SECURITY DEFINER RPC `get_course_landing` (миграция 0006).
// Возвращает только публично-полезные поля (course row + author display_name/avatar),
// не exposит внутренние user_profiles колонки (is_active, author_activated_at, etc.).

type CourseRow = Database['public']['Tables']['courses']['Row']
type LandingPayload = {
  course: CourseRow
  author: { user_id: string; display_name: string; avatar_url: string | null }
} | null

// Database.types.ts is hand-maintained with Functions: Record<string, never> —
// cast through `any` once on the rpc call, then narrow to LandingPayload.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const rpc = (client as any).rpc.bind(client) as (
  fn: string,
  args: Record<string, string>,
) => Promise<{ data: LandingPayload; error: unknown }>

const { data: landing, error: landingError } = await rpc('get_course_landing', {
  p_author_slug: authorSlug,
  p_course_slug: courseSlug,
})

if (landingError) {
  const message = landingError instanceof Error ? landingError.message : 'Ошибка загрузки курса'
  throw createError({ statusCode: 500, statusMessage: message })
}
if (!landing) throw createError({ statusCode: 404, statusMessage: 'Курс не найден' })

const profile = landing.author
const courseData = landing.course

// Fetch sections and published lessons
const sectionsStore = useSectionsStore()
const lessonsStore = useLessonsStore()

await sectionsStore.fetchByCourse(courseData.id)
const sections = computed(() => sectionsStore.sectionsByCourse(courseData.id))
const sectionIds = sections.value.map((s) => s.id)
if (sectionIds.length > 0) {
  await lessonsStore.fetchBySectionIds(sectionIds)
}

// Fetch enrollment status if user is logged in
const user = useSupabaseUser()
const enrollmentsStore = useCourseEnrollmentsStore()

if (user.value) {
  await enrollmentsStore.fetchForCourse(courseData.id)
}

const enrollment = computed(() => enrollmentsStore.enrollmentByCourseId(courseData.id))
const isEnrolled = computed(() => !!enrollment.value)

async function handleEnroll() {
  if (!user.value) {
    await navigateTo('/sign-in?next=' + encodeURIComponent(route.fullPath))
    return
  }
  await enrollmentsStore.enroll(courseData!.id)
  await navigateTo('/learn/' + courseData!.id)
}

function handleContinue() {
  navigateTo('/learn/' + courseData!.id)
}

function getAuthorInitials(name: string): string {
  return name
    .split(' ')
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
}
</script>

<template>
  <div class="min-h-svh bg-background">
    <div class="max-w-4xl mx-auto px-4 py-10 space-y-8">
      <!-- Cover image -->
      <div v-if="courseData!.cover_image" class="w-full aspect-video overflow-hidden rounded-lg">
        <img
          :src="courseData!.cover_image"
          :alt="courseData!.title"
          class="w-full h-full object-cover"
        />
      </div>

      <!-- Title -->
      <h1 class="text-3xl font-bold tracking-tight">{{ courseData!.title }}</h1>

      <!-- Author chip -->
      <div class="flex items-center gap-3">
        <Avatar class="h-9 w-9">
          <AvatarImage
            v-if="profile.avatar_url"
            :src="profile.avatar_url"
            :alt="profile.display_name"
          />
          <AvatarFallback>{{ getAuthorInitials(profile.display_name) }}</AvatarFallback>
        </Avatar>
        <span class="text-sm text-muted-foreground">{{ profile.display_name }}</span>
      </div>

      <!-- Description -->
      <p
        v-if="courseData!.description"
        class="text-base text-muted-foreground whitespace-pre-line"
      >
        {{ courseData!.description }}
      </p>

      <!-- CTA -->
      <div>
        <Button v-if="!user || !isEnrolled" size="lg" @click="handleEnroll">
          Записаться
        </Button>
        <Button v-else size="lg" @click="handleContinue">
          Продолжить
        </Button>
      </div>

      <!-- Program -->
      <div v-if="sections.length > 0" class="space-y-4">
        <h2 class="text-xl font-semibold">Программа курса</h2>
        <div class="space-y-4">
          <div
            v-for="section in sections"
            :key="section.id"
            class="border rounded-lg p-4 space-y-2"
          >
            <h3 class="font-medium">{{ section.title }}</h3>
            <ul class="space-y-1 pl-4">
              <li
                v-for="lesson in lessonsStore.lessonsBySection(section.id).filter(l => l.is_published)"
                :key="lesson.id"
                class="text-sm text-muted-foreground list-disc"
              >
                {{ lesson.title }}
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
