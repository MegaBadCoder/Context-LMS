<script setup lang="ts">
import { toast } from 'vue-sonner'
import { LogOut, Camera, ImageIcon, Loader2 } from 'lucide-vue-next'
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'
import { Avatar, AvatarFallback, AvatarImage } from '~/components/ui/avatar'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '~/components/ui/card'
import type { UserProfile } from '~~/types/database.types'
import { extractId } from '~/shared/lib/require-user'

const supabase = useSupabaseClient()
const user = useSupabaseUser()
// @nuxtjs/supabase v2 кладёт JWT payload — id в `sub`, не `id`. До этого фикса
// все upload/update-paths молча падали в guard'ы.
const userId = computed(() => extractId(user.value))

const profile = ref<UserProfile | null>(null)
const displayName = ref('')
const slug = ref('')
const slugError = ref('')

const loading = ref(true)
const saving = ref(false)
const savingSlug = ref(false)
const uploadingAvatar = ref(false)
const uploadingCover = ref(false)
const avatarFileInput = ref<HTMLInputElement | null>(null)
const coverFileInput = ref<HTMLInputElement | null>(null)

const initials = computed(() => {
  const name = displayName.value.trim()
  if (name) {
    const parts = name.split(/\s+/).filter(Boolean)
    const first = parts[0]?.charAt(0) ?? ''
    const second = parts[1]?.charAt(0) ?? ''
    return (first + second).toUpperCase()
  }
  return user.value?.email?.charAt(0).toUpperCase() ?? '?'
})

async function loadProfile() {
  if (!userId.value) return
  loading.value = true
  const { data, error } = await supabase
    .from('user_profiles')
    .select('*')
    .eq('user_id', userId.value)
    .single()
  loading.value = false
  if (error) {
    toast.error(`Не удалось загрузить профиль: ${error.message}`)
    return
  }
  profile.value = data
  displayName.value = data.display_name ?? ''
  slug.value = data.slug ?? ''
}

async function saveSlug() {
  if (!userId.value) return
  slugError.value = ''
  const trimmed = slug.value.trim().toLowerCase()
  if (!trimmed) {
    slugError.value = 'Slug не может быть пустым.'
    return
  }
  if (!/^[a-z0-9-]+$/.test(trimmed)) {
    slugError.value = 'Только латиница, цифры и дефис.'
    return
  }
  if (trimmed.length < 3 || trimmed.length > 50) {
    slugError.value = 'От 3 до 50 символов.'
    return
  }
  savingSlug.value = true
  const { data, error } = await supabase
    .from('user_profiles')
    .update({ slug: trimmed })
    .eq('user_id', userId.value)
    .select()
    .single()
  savingSlug.value = false
  if (error) {
    if ('code' in error && error.code === '23505') {
      slugError.value = 'Этот slug уже занят.'
    } else {
      toast.error(`Не сохранено: ${error.message}`)
    }
    return
  }
  profile.value = data
  slug.value = data.slug ?? ''
  toast.success('Slug обновлён.')
}

async function saveName() {
  if (!userId.value) return
  const trimmed = displayName.value.trim()
  if (!trimmed) {
    toast.error('Имя не может быть пустым.')
    return
  }
  saving.value = true
  const { data, error } = await supabase
    .from('user_profiles')
    .update({ display_name: trimmed })
    .eq('user_id', userId.value)
    .select()
    .single()
  saving.value = false
  if (error) {
    toast.error(`Не сохранено: ${error.message}`)
    return
  }
  profile.value = data
  toast.success('Имя обновлено.')
}

function pickAvatar() {
  avatarFileInput.value?.click()
}

function pickCover() {
  coverFileInput.value?.click()
}

type ImageKind = 'avatar' | 'cover'

async function uploadImage(kind: ImageKind, file: File) {
  if (!userId.value) return
  const bucket = kind === 'avatar' ? 'avatars' : 'covers'
  const column: 'avatar_url' | 'cover_image' = kind === 'avatar' ? 'avatar_url' : 'cover_image'
  const path = `${userId.value}/${kind}`

  const { error: uploadError } = await supabase.storage
    .from(bucket)
    .upload(path, file, { upsert: true, contentType: file.type })
  if (uploadError) {
    toast.error(`Загрузка не удалась: ${uploadError.message}`)
    return
  }

  const { data: publicData } = supabase.storage.from(bucket).getPublicUrl(path)
  const publicUrl = `${publicData.publicUrl}?v=${Date.now()}`

  const update: Partial<Omit<UserProfile, 'user_id'>> = { [column]: publicUrl }
  const { data: updated, error: updateError } = await supabase
    .from('user_profiles')
    .update(update)
    .eq('user_id', userId.value)
    .select()
    .single()
  if (updateError) {
    toast.error(`Не удалось сохранить URL: ${updateError.message}`)
    return
  }
  profile.value = updated
  toast.success(kind === 'avatar' ? 'Аватар обновлён.' : 'Фон обновлён.')
}

function validateImage(file: File): boolean {
  if (!file.type.startsWith('image/')) {
    toast.error('Нужен файл изображения.')
    return false
  }
  if (file.size > 5 * 1024 * 1024) {
    toast.error('Слишком большой файл (максимум 5 МБ).')
    return false
  }
  return true
}

async function onAvatarChange(e: Event) {
  const target = e.target as HTMLInputElement
  const file = target.files?.[0]
  target.value = ''
  if (!file || !validateImage(file)) return
  uploadingAvatar.value = true
  await uploadImage('avatar', file)
  uploadingAvatar.value = false
}

async function onCoverChange(e: Event) {
  const target = e.target as HTMLInputElement
  const file = target.files?.[0]
  target.value = ''
  if (!file || !validateImage(file)) return
  uploadingCover.value = true
  await uploadImage('cover', file)
  uploadingCover.value = false
}

async function onSignOut() {
  await supabase.auth.signOut()
  await navigateTo('/sign-in')
}

onMounted(loadProfile)
</script>

<template>
  <div class="min-h-svh bg-muted/30 p-6">
    <div class="max-w-2xl mx-auto space-y-6">
      <div class="flex items-center justify-between">
        <h1 class="text-2xl font-semibold tracking-tight">Профиль</h1>
        <Button variant="outline" size="sm" @click="onSignOut">
          <LogOut class="size-4" />
          Выйти
        </Button>
      </div>

      <Card class="overflow-hidden pt-0">
        <div
          class="relative h-40 bg-muted bg-cover bg-center"
          :style="profile?.cover_image ? { backgroundImage: `url(${profile.cover_image})` } : undefined"
        >
          <Button
            variant="secondary"
            size="sm"
            class="absolute top-3 right-3"
            :disabled="uploadingCover"
            @click="pickCover"
          >
            <Loader2 v-if="uploadingCover" class="size-4 animate-spin" />
            <ImageIcon v-else class="size-4" />
            {{ uploadingCover ? 'Загружаем…' : 'Сменить фон' }}
          </Button>
          <input
            ref="coverFileInput"
            type="file"
            accept="image/*"
            class="hidden"
            @change="onCoverChange"
          >
        </div>

        <CardHeader>
          <CardTitle>Основная информация</CardTitle>
          <CardDescription>{{ user?.email }}</CardDescription>
        </CardHeader>
        <CardContent class="space-y-6">
          <div class="flex items-center gap-5">
            <Avatar class="size-20">
              <AvatarImage v-if="profile?.avatar_url" :src="profile.avatar_url" alt="avatar" />
              <AvatarFallback class="text-xl">{{ initials }}</AvatarFallback>
            </Avatar>
            <div class="space-y-2">
              <Button variant="secondary" size="sm" :disabled="uploadingAvatar" @click="pickAvatar">
                <Loader2 v-if="uploadingAvatar" class="size-4 animate-spin" />
                <Camera v-else class="size-4" />
                {{ uploadingAvatar ? 'Загружаем…' : 'Сменить аватар' }}
              </Button>
              <p class="text-xs text-muted-foreground">PNG/JPG, до 5 МБ.</p>
              <input
                ref="avatarFileInput"
                type="file"
                accept="image/*"
                class="hidden"
                @change="onAvatarChange"
              >
            </div>
          </div>

          <form class="space-y-4" @submit.prevent="saveName">
            <div class="space-y-2">
              <Label for="display_name">Имя для отображения</Label>
              <Input id="display_name" v-model="displayName" :disabled="loading" />
            </div>
            <Button type="submit" :disabled="loading || saving">
              <Loader2 v-if="saving" class="size-4 animate-spin" />
              {{ saving ? 'Сохраняем…' : 'Сохранить' }}
            </Button>
          </form>

          <form class="space-y-4" @submit.prevent="saveSlug">
            <div class="space-y-2">
              <Label for="slug">Slug для публичной ссылки</Label>
              <Input
                id="slug"
                v-model="slug"
                :disabled="loading"
                placeholder="например, ivan-petrov"
                autocomplete="off"
              />
              <p v-if="slugError" class="text-xs text-destructive">{{ slugError }}</p>
              <p class="text-xs text-muted-foreground">
                Используется в URL опубликованных курсов: /courses/&lt;slug&gt;/&lt;course-slug&gt;.
                Только латиница, цифры, дефис; 3–50 символов.
              </p>
            </div>
            <Button type="submit" :disabled="loading || savingSlug">
              <Loader2 v-if="savingSlug" class="size-4 animate-spin" />
              {{ savingSlug ? 'Сохраняем…' : 'Сохранить slug' }}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  </div>
</template>
