<script setup lang="ts">
import { computed } from 'vue'
import { NodeViewWrapper } from '@tiptap/vue-3'
import type { NodeViewProps } from '@tiptap/vue-3'
import { useTestAssignmentsStore } from '~/entities/test-assignment'
import { useTestsStore } from '~/entities/test'
import { Switch } from '~/components/ui/switch'
import { Button } from '~/components/ui/button'
import { Card, CardContent } from '~/components/ui/card'
import { Trash2, Settings, ExternalLink } from 'lucide-vue-next'

const props = defineProps<NodeViewProps>()

const testsStore = useTestsStore()
const testAssignmentsStore = useTestAssignmentsStore()

const assignmentId = computed(() => props.node.attrs.assignment_id)
const gate = computed(() => Boolean(props.node.attrs.gate))

const assignment = computed(() => testAssignmentsStore.assignmentById(assignmentId.value))
const test = computed(() =>
  assignment.value ? testsStore.tests.find((t) => t.id === assignment.value!.test_id) : undefined,
)

function onToggleGate(value: boolean) {
  props.updateAttributes({ gate: value })
}
</script>

<template>
  <NodeViewWrapper class="my-3">
    <Card>
      <CardContent class="p-4">
        <div class="flex items-start justify-between gap-3">
          <div class="flex-1 min-w-0">
            <div class="font-semibold truncate">{{ test?.title ?? 'Тест' }}</div>
            <div class="text-sm text-muted-foreground mt-1">
              Проходной балл: {{ assignment?.passing_score ?? 70 }}%
            </div>
          </div>
          <div class="flex items-center gap-1 shrink-0">
            <Button variant="ghost" size="icon-sm" disabled title="Настройки (Phase 3)">
              <Settings class="size-4" />
            </Button>
            <a
              v-if="test"
              :href="`/studio/tests/${test.id}`"
              target="_blank"
              rel="noopener"
              class="inline-flex items-center justify-center h-8 w-8 rounded-md hover:bg-accent"
              aria-label="Открыть тест в студии"
            >
              <ExternalLink class="size-4" />
            </a>
            <Button
              variant="ghost"
              size="icon-sm"
              class="text-destructive hover:text-destructive"
              aria-label="Удалить тест из урока"
              @click="props.deleteNode"
            >
              <Trash2 class="size-4" />
            </Button>
          </div>
        </div>
        <div class="flex items-center gap-2 mt-3 pt-3 border-t">
          <Switch :model-value="gate" id="gate-toggle" @update:model-value="onToggleGate" />
          <label for="gate-toggle" class="text-sm cursor-pointer select-none">
            Блокировать контент ниже до сдачи теста
          </label>
        </div>
      </CardContent>
    </Card>
  </NodeViewWrapper>
</template>
