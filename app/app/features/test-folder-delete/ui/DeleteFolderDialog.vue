<script setup lang="ts">
import { toast } from 'vue-sonner'
import { useFoldersStore, type TestFolder, type FolderDeleteMode } from '~/entities/test-folder'
import { useTestsStore } from '~/entities/test'
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from '~/components/ui/alert-dialog'
import { RadioGroup, RadioGroupItem } from '~/components/ui/radio-group'
import { Label } from '~/components/ui/label'

const props = defineProps<{
  open: boolean
  folder: TestFolder
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
}>()

const foldersStore = useFoldersStore()
const testsStore = useTestsStore()

const deleteMode = ref<FolderDeleteMode>('move-children-up')
const loading = ref(false)

const childFoldersCount = computed(() =>
  foldersStore.folders.filter((f) => f.parent_folder_id === props.folder.id).length,
)

const childTestsCount = computed(() =>
  testsStore.byFolder[props.folder.id]?.length ?? 0,
)

const isEmpty = computed(() => childFoldersCount.value === 0 && childTestsCount.value === 0)

async function handleConfirm() {
  loading.value = true
  try {
    const mode: FolderDeleteMode = isEmpty.value ? 'reject-if-non-empty' : deleteMode.value
    await foldersStore.remove(props.folder.id, mode)
    toast.success('Папка удалена')
    emit('update:open', false)
  } catch (err) {
    if (err instanceof Error && err.message === 'FOLDER_NOT_EMPTY') {
      toast.error('Папка не пуста — удаление невозможно')
    } else {
      toast.error(err instanceof Error ? err.message : 'Ошибка при удалении папки')
    }
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <AlertDialog :open="props.open" @update:open="emit('update:open', $event)">
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Удалить папку «{{ props.folder.name }}»?</AlertDialogTitle>
        <AlertDialogDescription v-if="isEmpty">
          Папка пуста. Это действие необратимо.
        </AlertDialogDescription>
        <AlertDialogDescription v-else>
          В папке:
          <span v-if="childFoldersCount > 0">{{ childFoldersCount }} подпапок</span>
          <span v-if="childFoldersCount > 0 && childTestsCount > 0">, </span>
          <span v-if="childTestsCount > 0">{{ childTestsCount }} тестов</span>.
          Выберите действие:
        </AlertDialogDescription>
      </AlertDialogHeader>

      <div v-if="!isEmpty" class="py-2">
        <RadioGroup v-model="deleteMode" class="flex flex-col gap-3">
          <div class="flex items-start gap-3">
            <RadioGroupItem id="mode-move" value="move-children-up" class="mt-0.5" />
            <Label for="mode-move" class="cursor-pointer font-normal">
              Переместить содержимое в родительскую папку
            </Label>
          </div>
        </RadioGroup>
      </div>

      <AlertDialogFooter>
        <AlertDialogCancel :disabled="loading" @click="emit('update:open', false)">
          Отмена
        </AlertDialogCancel>
        <AlertDialogAction
          :disabled="loading"
          class="bg-destructive hover:bg-destructive/90"
          @click="handleConfirm"
        >
          Удалить
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
</template>
