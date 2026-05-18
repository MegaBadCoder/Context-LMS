<script setup lang="ts">
// Конечная точка для OAuth / email-confirmation callback от Supabase.
// @nuxtjs/supabase сам обработает токен из URL и установит cookie-сессию.
// Здесь только редиректим в профиль после установки сессии.
const user = useSupabaseUser()

watch(
  user,
  (u) => {
    if (u) navigateTo('/profile')
  },
  { immediate: true },
)
</script>

<template>
  <div class="min-h-svh grid place-items-center text-muted-foreground">
    Подтверждаем сессию…
  </div>
</template>
