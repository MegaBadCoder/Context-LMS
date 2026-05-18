import { describe, it, expect } from 'vitest'
import { buildTree, isDescendant } from './folder-tree'
import type { FlatFolder, FolderNode } from './folder-tree'

describe('buildTree', () => {
  it('builds a simple parent-child tree correctly', () => {
    const folders: FlatFolder[] = [
      { id: 'A', parent_folder_id: null, name: 'A', order_index: 0 },
      { id: 'B', parent_folder_id: 'A', name: 'B', order_index: 0 },
    ]
    const testsByFolder: Record<string, number> = { A: 2, B: 1 }
    const tree = buildTree(folders, testsByFolder)

    expect(tree).toHaveLength(1)
    const rootA = tree[0]!
    expect(rootA.id).toBe('A')
    expect(rootA.testsCountSubtree).toBe(3) // own 2 + child 1
    expect(rootA.children).toHaveLength(1)

    const childB = rootA.children[0]!
    expect(childB.id).toBe('B')
    expect(childB.children).toHaveLength(0)
    expect(childB.testsCountSubtree).toBe(1)
  })

  it('orphan folders (parent_folder_id points to non-existent id) go to root', () => {
    const folders: FlatFolder[] = [
      { id: 'A', parent_folder_id: null, name: 'A', order_index: 0 },
      { id: 'orphan', parent_folder_id: 'nonexistent', name: 'Orphan', order_index: 0 },
    ]
    const tree = buildTree(folders, {})

    const ids = tree.map((n) => n.id)
    expect(ids).toContain('A')
    expect(ids).toContain('orphan')
    expect(tree).toHaveLength(2)
  })

  it('siblings are sorted by order_index ascending', () => {
    const folders: FlatFolder[] = [
      { id: 'parent', parent_folder_id: null, name: 'Parent', order_index: 0 },
      { id: 'child2', parent_folder_id: 'parent', name: 'Child2', order_index: 2 },
      { id: 'child1', parent_folder_id: 'parent', name: 'Child1', order_index: 1 },
      { id: 'child0', parent_folder_id: 'parent', name: 'Child0', order_index: 0 },
    ]
    const tree = buildTree(folders, {})
    const childIds = tree[0]!.children.map((c) => c.id)
    expect(childIds).toEqual(['child0', 'child1', 'child2'])
  })

  it('testsByFolder missing key for folder → testsCountSubtree uses 0 for that folder own count', () => {
    const folders: FlatFolder[] = [
      { id: 'A', parent_folder_id: null, name: 'A', order_index: 0 },
      { id: 'B', parent_folder_id: 'A', name: 'B', order_index: 0 },
    ]
    // A has no key in testsByFolder, B has 3
    const testsByFolder: Record<string, number> = { B: 3 }
    const tree = buildTree(folders, testsByFolder)
    expect(tree[0]!.testsCountSubtree).toBe(3) // 0 (A own) + 3 (B subtree)
    expect(tree[0]!.children[0]!.testsCountSubtree).toBe(3) // B own
  })

  it('empty folders array → empty root', () => {
    const tree = buildTree([], {})
    expect(tree).toEqual([])
  })

  it('deeper tree: A → B → C, testsCountSubtree propagates upwards', () => {
    const folders: FlatFolder[] = [
      { id: 'A', parent_folder_id: null, name: 'A', order_index: 0 },
      { id: 'B', parent_folder_id: 'A', name: 'B', order_index: 0 },
      { id: 'C', parent_folder_id: 'B', name: 'C', order_index: 0 },
    ]
    const testsByFolder: Record<string, number> = { A: 1, B: 2, C: 3 }
    const tree = buildTree(folders, testsByFolder)
    const nodeA = tree[0]!
    expect(nodeA.testsCountSubtree).toBe(6) // 1 + 2 + 3
    const nodeB = nodeA.children[0]!
    expect(nodeB.testsCountSubtree).toBe(5) // 2 + 3
    const nodeC = nodeB.children[0]!
    expect(nodeC.testsCountSubtree).toBe(3) // leaf
  })

  it('multiple root-level folders sorted by order_index', () => {
    const folders: FlatFolder[] = [
      { id: 'R2', parent_folder_id: null, name: 'Root2', order_index: 2 },
      { id: 'R0', parent_folder_id: null, name: 'Root0', order_index: 0 },
      { id: 'R1', parent_folder_id: null, name: 'Root1', order_index: 1 },
    ]
    const tree = buildTree(folders, {})
    expect(tree.map((n) => n.id)).toEqual(['R0', 'R1', 'R2'])
  })
})

describe('isDescendant', () => {
  const folders: FlatFolder[] = [
    { id: 'A', parent_folder_id: null, name: 'A', order_index: 0 },
    { id: 'B', parent_folder_id: 'A', name: 'B', order_index: 0 },
    { id: 'C', parent_folder_id: 'B', name: 'C', order_index: 0 },
    { id: 'D', parent_folder_id: 'A', name: 'D', order_index: 1 }, // sibling of B
  ]

  it('direct child: isDescendant(A, B) → true (A is ancestor of B)', () => {
    expect(isDescendant('A', 'B', folders)).toBe(true)
  })

  it('grandchild: isDescendant(A, C) → true', () => {
    expect(isDescendant('A', 'C', folders)).toBe(true)
  })

  it('sibling: isDescendant(B, D) → false', () => {
    expect(isDescendant('B', 'D', folders)).toBe(false)
  })

  it('self: isDescendant(A, A) → false (by convention)', () => {
    expect(isDescendant('A', 'A', folders)).toBe(false)
  })

  it('root has no ancestors: isDescendant(A, B) where B.parent=null → uses given folders', () => {
    // A has no parent (is root) — checking if unknown X is descendant of A but X has null parent
    const f: FlatFolder[] = [
      { id: 'X', parent_folder_id: null, name: 'X', order_index: 0 },
    ]
    expect(isDescendant('A', 'X', f)).toBe(false)
  })

  it('non-descendant: isDescendant(B, D) → false', () => {
    // D's parent is A, not B
    expect(isDescendant('B', 'D', folders)).toBe(false)
  })

  it('cycle protection: A.parent=B, B.parent=A → does not infinite-loop, returns false', () => {
    const cyclicFolders: FlatFolder[] = [
      { id: 'A', parent_folder_id: 'B', name: 'A', order_index: 0 },
      { id: 'B', parent_folder_id: 'A', name: 'B', order_index: 0 },
    ]
    // Neither is really descendant of the other in a meaningful sense; must not hang
    const result = isDescendant('X', 'A', cyclicFolders)
    expect(result).toBe(false) // X is not even in the folders
  })

  it('cycle protection with real cycle: checking C as descendant of X in cyclic data', () => {
    const cyclicFolders: FlatFolder[] = [
      { id: 'A', parent_folder_id: 'B', name: 'A', order_index: 0 },
      { id: 'B', parent_folder_id: 'A', name: 'B', order_index: 0 },
      { id: 'C', parent_folder_id: 'A', name: 'C', order_index: 0 },
    ]
    // Walking up from C: C → A → B → A (cycle). Should stop and return false.
    expect(isDescendant('X', 'C', cyclicFolders)).toBe(false)
  })
})
