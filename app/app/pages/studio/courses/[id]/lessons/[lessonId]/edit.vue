<script setup lang="ts">
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '~/components/ui/card'

definePageMeta({ ssr: false })

const courseId = computed(() => useRoute().params.id as string)
</script>

<template>
  <div class="min-h-svh p-6">
    <div class="mb-6">
      <NuxtLink
        :to="`/studio/courses/${courseId}`"
        class="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground w-fit"
      >
        ← К курсу
      </NuxtLink>
    </div>

    <div class="mx-auto max-w-2xl">
      <Card>
        <CardHeader>
          <CardTitle>Урок</CardTitle>
        </CardHeader>
        <CardContent>
          <p class="text-sm text-muted-foreground">
            Редактор урока появится в следующей фазе (Phase 4).
          </p>
        </CardContent>
      </Card>
    </div>
  </div>
</template>
