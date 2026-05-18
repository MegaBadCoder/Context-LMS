<template>
  <div class="flex items-center">
    <h1
      v-if="!editing"
      class="cursor-pointer text-xl font-semibold hover:underline"
      @click="startEditing"
    >
      {{ test.title }}
    </h1>
    <Input
      v-else
      ref="inputRef"
      v-model="localTitle"
      class="text-xl font-semibold"
      @blur="handleBlur"
      @keydown.enter="handleSave"
      @keydown.esc="handleCancel"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, nextTick } from 'vue'
import { toast } from 'vue-sonner'
import { Input } from '~/components/ui/input'
import { useTestsStore } from '~/entities/test'
import type { Test } from '~/entities/test'

const props = defineProps<{
  test: Test
}>()

const store = useTestsStore()

const editing = ref(false)
const localTitle = ref('')
const inputRef = ref<InstanceType<typeof Input> | null>(null)

function startEditing() {
  localTitle.value = props.test.title
  editing.value = true
  nextTick(() => {
    const el = inputRef.value?.$el as HTMLInputElement | undefined
    el?.focus()
    el?.select()
  })
}

function handleCancel() {
  editing.value = false
}

async function handleSave() {
  const trimmed = localTitle.value.trim()
  if (!trimmed) {
    toast.error('Название не может быть пустым.')
    return
  }
  if (trimmed.length > 200) {
    toast.error('Название не может быть длиннее 200 символов.')
    return
  }
  editing.value = false
  await store.rename(props.test.id, trimmed)
  toast.success('Название обновлено.')
}

async function handleBlur() {
  if (!editing.value) return
  await handleSave()
}
</script>
