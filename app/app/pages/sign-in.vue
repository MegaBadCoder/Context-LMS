<script setup lang="ts">
import { toast } from 'vue-sonner'
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '~/components/ui/card'

definePageMeta({
  auth: { redirectIfAuthenticated: '/profile' },
})

const supabase = useSupabaseClient()
const route = useRoute()

const email = ref('')
const password = ref('')
const loading = ref(false)

async function onSubmit() {
  if (!email.value || password.value.length < 6) {
    toast.error('Введите email и пароль (минимум 6 символов).')
    return
  }
  loading.value = true
  const { error } = await supabase.auth.signInWithPassword({
    email: email.value,
    password: password.value,
  })
  loading.value = false
  if (error) {
    toast.error(error.message)
    return
  }
  toast.success('Вход выполнен.')
  const next = route.query.next
  // Reject `//evil.com` (protocol-relative) и `/\evil.com` (бэкслэш-trick,
  // некоторые движки нормализуют его в `//`).
  const isSafe =
    typeof next === 'string' &&
    next.startsWith('/') &&
    !next.startsWith('//') &&
    !next.startsWith('/\\')
  await navigateTo(isSafe ? next : '/profile')
}
</script>

<template>
  <div class="min-h-svh grid place-items-center p-6 bg-muted/30">
    <Card class="w-full max-w-sm">
      <CardHeader>
        <CardTitle>Вход</CardTitle>
        <CardDescription>Войдите, чтобы перейти в свой профиль.</CardDescription>
      </CardHeader>
      <form @submit.prevent="onSubmit">
        <CardContent class="space-y-4">
          <div class="space-y-2">
            <Label for="email">Email</Label>
            <Input id="email" v-model="email" type="email" autocomplete="email" required />
          </div>
          <div class="space-y-2">
            <Label for="password">Пароль</Label>
            <Input id="password" v-model="password" type="password" autocomplete="current-password" required />
          </div>
        </CardContent>
        <CardFooter class="flex flex-col gap-3">
          <Button type="submit" class="w-full" :disabled="loading">
            {{ loading ? 'Входим…' : 'Войти' }}
          </Button>
          <p class="text-sm text-muted-foreground">
            Нет аккаунта?
            <NuxtLink to="/sign-up" class="text-foreground underline underline-offset-4">
              Зарегистрироваться
            </NuxtLink>
          </p>
        </CardFooter>
      </form>
    </Card>
  </div>
</template>
