<template>
  <AlertDialog :open="open" @update:open="emit('update:open', $event)">
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Удалить вопрос?</AlertDialogTitle>
        <AlertDialogDescription>
          Это действие необратимо. Прошлые попытки сохраняют свои результаты.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel @click="emit('update:open', false)">Отмена</AlertDialogCancel>
        <AlertDialogAction @click="handleConfirm">Удалить</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
</template>

<script setup lang="ts">
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '~/components/ui/alert-dialog'
import { useQuestionsStore } from '~/entities/test-question'

const props = defineProps<{
  qid: string
  open: boolean
}>()

const emit = defineEmits<{
  'update:open': [boolean]
}>()

const store = useQuestionsStore()

async function handleConfirm() {
  await store.remove(props.qid)
  emit('update:open', false)
}
</script>
