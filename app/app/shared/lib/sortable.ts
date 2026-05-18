/**
 * Thin typed wrapper around `useSortable` from `@vueuse/integrations/useSortable`.
 *
 * Provides a type-safe overload with an explicit `SortableEndEvent` shape so
 * callers don't need to import SortableJS types directly.
 */
import { useSortable, type UseSortableOptions } from '@vueuse/integrations/useSortable'
import type { MaybeRef } from 'vue'
import type { MaybeRefOrGetter, MaybeElement } from '@vueuse/core'

export type SortableEndEvent = {
  oldIndex: number
  newIndex: number
}

export function useTypedSortable<T>(
  el: MaybeRefOrGetter<MaybeElement>,
  items: MaybeRef<T[]>,
  opts: UseSortableOptions & { onEnd?: (evt: SortableEndEvent) => void } = {},
) {
  return useSortable(el, items, opts)
}
