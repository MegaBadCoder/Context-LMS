<template>
  <div>
    <NuxtRouteAnnouncer />
    <NuxtPage />
    <Toaster position="top-right" rich-colors />
  </div>
</template>

<script setup lang="ts">
import { Toaster } from '~/components/ui/sonner'
</script>
