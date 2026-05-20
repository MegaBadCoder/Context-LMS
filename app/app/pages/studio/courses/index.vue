<script setup lang="ts">
import { CoursesLibrary } from '~/widgets/courses-library'

definePageMeta({ ssr: false })
</script>

<template>
  <div class="min-h-svh p-6">
    <CoursesLibrary />
  </div>
</template>
