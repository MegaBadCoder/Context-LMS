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

const supabase = useSupabaseClient()

const displayName = ref('')
const email = ref('')
const password = ref('')
const loading = ref(false)

async function onSubmit() {
  if (!email.value || password.value.length < 6) {
    toast.error('Введите email и пароль (минимум 6 символов).')
    return
  }
  loading.value = true
  const { data, error } = await supabase.auth.signUp({
    email: email.value,
    password: password.value,
    options: {
      data: {
        display_name: displayName.value.trim(),
      },
    },
  })
  loading.value = false
  if (error) {
    toast.error(error.message)
    return
  }
  if (data.session) {
    toast.success('Аккаунт создан.')
    await navigateTo('/profile')
  } else {
    toast.success('Письмо с подтверждением отправлено. Подтвердите email и войдите.')
    await navigateTo('/sign-in')
  }
}
</script>

<template>
  <div class="min-h-svh grid place-items-center p-6 bg-muted/30">
    <Card class="w-full max-w-sm">
      <CardHeader>
        <CardTitle>Регистрация</CardTitle>
        <CardDescription>Создайте аккаунт, чтобы начать.</CardDescription>
      </CardHeader>
      <form @submit.prevent="onSubmit">
        <CardContent class="space-y-4">
          <div class="space-y-2">
            <Label for="display_name">Имя для отображения</Label>
            <Input id="display_name" v-model="displayName" autocomplete="name" />
          </div>
          <div class="space-y-2">
            <Label for="email">Email</Label>
            <Input id="email" v-model="email" type="email" autocomplete="email" required />
          </div>
          <div class="space-y-2">
            <Label for="password">Пароль</Label>
            <Input id="password" v-model="password" type="password" autocomplete="new-password" required />
          </div>
        </CardContent>
        <CardFooter class="flex flex-col gap-3">
          <Button type="submit" class="w-full" :disabled="loading">
            {{ loading ? 'Создаём…' : 'Создать аккаунт' }}
          </Button>
          <p class="text-sm text-muted-foreground">
            Уже есть аккаунт?
            <NuxtLink to="/sign-in" class="text-foreground underline underline-offset-4">
              Войти
            </NuxtLink>
          </p>
        </CardFooter>
      </form>
    </Card>
  </div>
</template>
