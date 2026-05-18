import { toast } from 'vue-sonner'
import { useTypedSortable } from '~/shared/lib/sortable'
import { useTestsStore } from '~/entities/test'

export function useTestDnd(
  containerRef: Ref<HTMLElement | null>,
  currentFolderId: string | null,
) {
  const store = useTestsStore()

  const testsForFolder = computed(() =>
    store.byFolder[currentFolderId ?? '__root__'] ?? [],
  )

  useTypedSortable(containerRef, testsForFolder, {
    group: { name: 'tests', pull: true, put: true },
    animation: 150,
    onEnd: (evt) => {
      const el = (evt as unknown as { item?: HTMLElement }).item
      if (!el) return
      const testId = el.getAttribute('data-test-id')
      if (!testId) return

      const toEl = (evt as unknown as { to?: HTMLElement }).to
      const newFolderIdAttr = toEl?.getAttribute('data-folder-id')
      // null means root
      const newFolderId: string | null = newFolderIdAttr ?? null

      store.moveToFolder(testId, newFolderId).catch((err: unknown) => {
        toast.error(err instanceof Error ? err.message : 'Ошибка при перемещении теста')
      })
    },
  })
}
