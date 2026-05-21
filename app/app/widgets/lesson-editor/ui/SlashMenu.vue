<script setup lang="ts">
import { ref, watch } from 'vue'
import type { SlashItem } from '../model/slash-suggestion'

const props = defineProps<{
  items: SlashItem[]
  command: (item: SlashItem) => void
}>()

const selectedIndex = ref(0)

watch(
  () => props.items,
  () => {
    selectedIndex.value = 0
  },
)

function selectItem(index: number): void {
  const item = props.items[index]
  if (item) {
    props.command(item)
  }
}

function onKeyDown(event: KeyboardEvent): boolean {
  if (event.key === 'ArrowDown') {
    selectedIndex.value = (selectedIndex.value + 1) % props.items.length
    return true
  }
  if (event.key === 'ArrowUp') {
    selectedIndex.value = (selectedIndex.value - 1 + props.items.length) % props.items.length
    return true
  }
  if (event.key === 'Enter') {
    selectItem(selectedIndex.value)
    return true
  }
  return false
}

defineExpose({ onKeyDown })
</script>

<template>
  <!-- mousedown.prevent на корневом div предотвращает блюр editor'а при клике
       по button'ам внутри popup'а. Без этого focus уходит на button → Suggestion
       видит lost selection → onExit раньше чем click handler запустит command. -->
  <div
    class="bg-popover border rounded-md shadow-md py-1 min-w-[200px] max-h-[300px] overflow-y-auto"
    @mousedown.prevent
  >
    <button
      v-for="(item, index) in items"
      :key="item.name"
      type="button"
      :class="[
        'w-full text-left px-3 py-1.5 text-sm hover:bg-accent',
        index === selectedIndex && 'bg-accent',
      ]"
      @click="selectItem(index)"
      @mouseenter="selectedIndex = index"
    >
      {{ item.name }}
    </button>
    <div v-if="items.length === 0" class="px-3 py-2 text-sm text-muted-foreground">
      Нет совпадений
    </div>
  </div>
</template>
