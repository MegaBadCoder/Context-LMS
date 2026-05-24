import { useSupabaseClient } from '#imports'
import type { Database } from '~~/types/database.types'

export async function fetchPassedByAssignments(args: {
  assignmentIds: string[]
  enrollmentId: string
  passingScoreById: Record<string, number>
}): Promise<Set<string>> {
  if (args.assignmentIds.length === 0) return new Set<string>()

  const client = useSupabaseClient<Database>()
  const { data, error } = await client
    .from('test_attempts')
    .select('assignment_id, percentage')
    .in('assignment_id', args.assignmentIds)
    .eq('enrollment_id', args.enrollmentId)
    .not('percentage', 'is', null)
  if (error) throw error

  const passed = new Set<string>()
  for (const row of data ?? []) {
    if (row.assignment_id && row.percentage !== null) {
      const need = args.passingScoreById[row.assignment_id]
      if (need !== undefined && row.percentage >= need) passed.add(row.assignment_id)
    }
  }
  return passed
}
