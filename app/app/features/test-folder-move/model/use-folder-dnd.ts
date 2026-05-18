import { toast } from 'vue-sonner'
import { useTypedSortable } from '~/shared/lib/sortable'
import { isDescendant, type FlatFolder } from '~/shared/lib/folder-tree'
import { useFoldersStore } from '~/entities/test-folder'

export function useFolderDnd(
  containerRef: Ref<HTMLElement | null>,
  targetParentId: string | null,
) {
  const store = useFoldersStore()

  useTypedSortable(containerRef, store.folders, {
    group: 'folders',
    animation: 150,
    onEnd: (evt) => {
      const el = (evt as unknown as { item?: HTMLElement }).item
      if (!el) return
      const movedFolderId = el.getAttribute('data-folder-id')
      if (!movedFolderId) return

      const toEl = (evt as unknown as { to?: HTMLElement }).to
      const newParentId: string | null =
        toEl?.getAttribute('data-parent-folder-id') ?? targetParentId

      // No-op if dropped on itself
      if (newParentId === movedFolderId) return

      // Cycle check: cannot move a folder into its own descendant
      const flat: FlatFolder[] = store.folders.map((f) => ({
        id: f.id,
        parent_folder_id: f.parent_folder_id,
        name: f.name,
        order_index: f.order_index,
      }))

      if (newParentId !== null && isDescendant(movedFolderId, newParentId, flat)) {
        toast.error('Нельзя переместить папку в её потомка')
        return
      }

      store.move(movedFolderId, newParentId).catch((err: unknown) => {
        toast.error(err instanceof Error ? err.message : 'Ошибка при перемещении папки')
      })
    },
  })
}
