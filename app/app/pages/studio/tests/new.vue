<script setup lang="ts">
import { CreateTestForm } from '~/features/test-create'

definePageMeta({ ssr: false })

const route = useRoute()
const defaultFolderId = computed(() =>
  typeof route.query.folder === 'string' ? route.query.folder : null,
)
</script>

<template>
  <div class="min-h-svh grid place-items-center p-6 bg-muted/30">
    <div class="w-full max-w-lg">
      <h1 class="text-2xl font-semibold mb-6">Новый тест</h1>
      <CreateTestForm :default-folder-id="defaultFolderId" />
    </div>
  </div>
</template>
