<template>
  <TooltipProvider>
    <Tooltip>
      <TooltipTrigger as-child>
        <Button
          variant="ghost"
          size="icon"
          class="h-8 w-8"
          @click="handleClick"
        >
          <Eye v-if="isActive" class="h-4 w-4" />
          <EyeOff v-else class="h-4 w-4" />
        </Button>
      </TooltipTrigger>
      <TooltipContent>
        {{ isActive ? 'Скрыть вопрос' : 'Показать вопрос' }}
      </TooltipContent>
    </Tooltip>
  </TooltipProvider>
</template>

<script setup lang="ts">
import { Eye, EyeOff } from 'lucide-vue-next'
import { Button } from '~/components/ui/button'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '~/components/ui/tooltip'
import { useQuestionsStore } from '~/entities/test-question'

const props = defineProps<{
  isActive: boolean
  qid: string
}>()

const store = useQuestionsStore()

async function handleClick() {
  await store.toggleActive(props.qid, !props.isActive)
}
</script>
