<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useTestsStore } from '~/entities/test'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '~/components/ui/dialog'
import { Input } from '~/components/ui/input'
import { Button } from '~/components/ui/button'

const props = defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  selected: [testId: string]
  cancelled: []
}>()

const testsStore = useTestsStore()

onMounted(async () => {
  if (!testsStore.loaded) await testsStore.fetchAll()
})

const searchQuery = ref('')

const filteredTests = computed(() =>
  testsStore.tests.filter((t) =>
    t.title.toLowerCase().includes(searchQuery.value.toLowerCase()),
  ),
)

function handleOpenChange(value: boolean) {
  emit('update:open', value)
  if (!value) emit('cancelled')
}
</script>

<template>
  <Dialog :open="props.open" @update:open="handleOpenChange">
    <DialogContent class="sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>Вставить тест</DialogTitle>
      </DialogHeader>

      <Input v-model="searchQuery" placeholder="Поиск тестов..." class="mt-2" />

      <div v-if="testsStore.loaded && testsStore.tests.length === 0" class="py-6 text-center text-sm text-muted-foreground">
        У вас нет тестов. Создайте в
        <NuxtLink to="/studio/tests" class="text-primary underline">/studio/tests</NuxtLink>
      </div>

      <template v-else>
        <div class="max-h-[400px] overflow-y-auto mt-2 flex flex-col gap-1">
          <div
            v-for="test in filteredTests"
            :key="test.id"
            class="flex items-center justify-between gap-3 rounded-md px-3 py-2 hover:bg-accent"
          >
            <span class="truncate text-sm">{{ test.title }}</span>
            <Button
              variant="outline"
              size="sm"
              @click="emit('selected', test.id)"
            >
              Вставить
            </Button>
          </div>
          <div
            v-if="filteredTests.length === 0 && testsStore.tests.length > 0"
            class="py-4 text-center text-sm text-muted-foreground"
          >
            Нет совпадений
          </div>
        </div>
      </template>
    </DialogContent>
  </Dialog>
</template>
