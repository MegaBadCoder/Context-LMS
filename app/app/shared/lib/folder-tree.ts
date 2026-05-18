/**
 * Pure folder-tree utilities.
 *
 * No Vue/Nuxt/Supabase imports — this is a plain TypeScript module.
 */

export type FlatFolder = {
  id: string
  parent_folder_id: string | null
  name: string
  order_index: number
}

export type FolderNode = FlatFolder & {
  children: FolderNode[]
  testsCountSubtree: number
}

/**
 * Builds a tree from a flat folder list.
 *
 * Orphan folders (parent_folder_id references a non-existent id) are promoted
 * to the root level. Siblings are sorted by order_index ascending.
 *
 * `testsCountSubtree` for each node is the sum of own tests (from testsByFolder)
 * plus all tests in the subtree below.
 *
 * Hard DFS depth limit of 1000 guards against corrupted cyclic data causing
 * a stack overflow.
 */
export function buildTree(
  folders: FlatFolder[],
  testsByFolder: Record<string, number>,
): FolderNode[] {
  const MAX_DEPTH = 1000

  // Pass 1: index all folders by id
  const nodeMap = new Map<string, FolderNode>()
  for (const f of folders) {
    nodeMap.set(f.id, { ...f, children: [], testsCountSubtree: 0 })
  }

  // Pass 2: assign children — orphans go to rootList
  const rootList: FolderNode[] = []
  for (const f of folders) {
    const node = nodeMap.get(f.id)!
    if (f.parent_folder_id === null || !nodeMap.has(f.parent_folder_id)) {
      rootList.push(node)
    } else {
      nodeMap.get(f.parent_folder_id)!.children.push(node)
    }
  }

  // Sort all sibling lists by order_index
  const sortChildren = (nodes: FolderNode[]): void => {
    nodes.sort((a, b) => a.order_index - b.order_index)
    for (const n of nodes) sortChildren(n.children)
  }
  sortChildren(rootList)

  // Pass 3: post-order DFS to compute testsCountSubtree
  const computeCount = (node: FolderNode, depth: number): number => {
    if (depth > MAX_DEPTH) return 0
    const own = testsByFolder[node.id] ?? 0
    let childSum = 0
    for (const child of node.children) {
      childSum += computeCount(child, depth + 1)
    }
    node.testsCountSubtree = own + childSum
    return node.testsCountSubtree
  }

  for (const root of rootList) {
    computeCount(root, 0)
  }

  return rootList
}

/**
 * Returns true if `candidateAncestorId` is an ancestor of `nodeId` in the
 * given flat folder list.
 *
 * **By convention:** a node is NOT considered its own ancestor —
 * `isDescendant(id, id, folders)` returns false.
 *
 * Cycle protection: a Set of visited node ids is maintained during the upward
 * walk. If a cycle is detected the function returns false (does not throw) to
 * avoid crashing the UI on corrupted data.
 */
export function isDescendant(
  candidateAncestorId: string,
  nodeId: string,
  folders: FlatFolder[],
): boolean {
  if (nodeId === candidateAncestorId) return false

  // Build a parent lookup map
  const parentMap = new Map<string, string | null>()
  for (const f of folders) {
    parentMap.set(f.id, f.parent_folder_id)
  }

  const visited = new Set<string>()
  let current: string | null = nodeId

  while (current !== null) {
    if (visited.has(current)) {
      // Cycle detected — break out
      return false
    }
    visited.add(current)

    const nextParent: string | null = parentMap.get(current) ?? null
    if (nextParent === candidateAncestorId) return true
    current = nextParent
  }

  return false
}
