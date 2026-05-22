<script setup lang="ts">
import { onMounted, computed } from 'vue'
import { useCourseEnrollmentsStore } from '~/entities/course-enrollment'
import type { EnrichedEnrollment } from '~/entities/course-enrollment'
import Card from '~/components/ui/card/Card.vue'
import CardHeader from '~/components/ui/card/CardHeader.vue'
import CardTitle from '~/components/ui/card/CardTitle.vue'
import CardContent from '~/components/ui/card/CardContent.vue'
import CardFooter from '~/components/ui/card/CardFooter.vue'
import { Button } from '~/components/ui/button'

definePageMeta({ ssr: false })

const enrollmentsStore = useCourseEnrollmentsStore()

onMounted(async () => {
  await enrollmentsStore.fetchByUser()
})

const enrollments = computed<EnrichedEnrollment[]>(() => enrollmentsStore.byUser)
</script>

<template>
  <div class="container mx-auto px-4 py-8 max-w-5xl">
    <h1 class="text-3xl font-bold mb-8">Моё обучение</h1>

    <!-- Empty state -->
    <div v-if="enrollmentsStore.loaded && enrollments.length === 0" class="text-muted-foreground text-center py-16">
      Вы пока не записаны ни на один курс. Найдите курс в каталоге и нажмите Записаться.
    </div>

    <!-- Enrollments grid -->
    <div v-else class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
      <Card
        v-for="enrollment in enrollments"
        :key="enrollment.id"
        class="overflow-hidden"
      >
        <!-- Cover image -->
        <div class="h-40 bg-muted overflow-hidden">
          <img
            v-if="enrollment.courses?.cover_image"
            :src="enrollment.courses.cover_image"
            :alt="enrollment.courses.title"
            class="w-full h-full object-cover"
          />
          <div v-else class="w-full h-full flex items-center justify-center text-muted-foreground text-sm">
            Нет обложки
          </div>
        </div>

        <CardHeader class="pt-4">
          <CardTitle class="text-base leading-snug">
            {{ enrollment.courses?.title }}
          </CardTitle>
        </CardHeader>

        <CardContent>
          <!-- author_user_id present but display_name not in join — omit -->
        </CardContent>

        <CardFooter>
          <NuxtLink :to="`/learn/${enrollment.course_id}`" class="w-full">
            <Button class="w-full">Продолжить</Button>
          </NuxtLink>
        </CardFooter>
      </Card>
    </div>
  </div>
</template>
