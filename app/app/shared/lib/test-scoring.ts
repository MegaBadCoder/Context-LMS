/**
 * Pure scoring utilities for test attempts.
 *
 * No Vue/Nuxt/Supabase imports — this is a plain TypeScript module.
 */

export type ScoringQuestion =
  | { id: string; type: 'single_choice'; options: { id: string; isCorrect: boolean }[] }
  | { id: string; type: 'multiple_choice'; options: { id: string; isCorrect: boolean }[] }
  | { id: string; type: 'matching'; pairs: { id: string; correctMatch: string }[] }

export type ScoringResponse =
  | { kind: 'single_choice'; selectedOptionId: string | null }
  | { kind: 'multiple_choice'; selectedOptionIds: string[] }
  | { kind: 'matching'; selections: Record<string, string> }

export function scoreQuestion(
  q: ScoringQuestion,
  r: ScoringResponse,
): { pointsEarned: number; maxPoints: number; isFullyCorrect: boolean } {
  if (q.type === 'single_choice') {
    if (r.kind !== 'single_choice') throw new Error('response kind mismatch')
    const correct = q.options.find((o) => o.isCorrect)
    const maxPoints = 1
    if (correct === undefined) {
      // No correct option defined — defensive
      return { pointsEarned: 0, maxPoints: 0, isFullyCorrect: false }
    }
    const isFullyCorrect = r.selectedOptionId === correct.id
    return { pointsEarned: isFullyCorrect ? 1 : 0, maxPoints, isFullyCorrect }
  }

  if (q.type === 'multiple_choice') {
    if (r.kind !== 'multiple_choice') throw new Error('response kind mismatch')
    const cardC = q.options.filter((o) => o.isCorrect).length
    const k = q.options.length
    const maxPoints = cardC

    // Defensive: division by zero when cardC === 0 or cardC === k
    if (cardC === 0 || cardC === k) {
      return { pointsEarned: 0, maxPoints, isFullyCorrect: false }
    }

    const selectedSet = new Set(r.selectedOptionIds)
    let c = 0 // correct selections
    let w = 0 // wrong selections
    for (const opt of q.options) {
      if (selectedSet.has(opt.id)) {
        if (opt.isCorrect) c++
        else w++
      }
    }

    const pointsEarned = Math.max(0, c - w * cardC / (k - cardC))
    const isFullyCorrect = c === cardC && w === 0
    return { pointsEarned, maxPoints, isFullyCorrect }
  }

  if (q.type === 'matching') {
    if (r.kind !== 'matching') throw new Error('response kind mismatch')
    const maxPoints = q.pairs.length
    let pointsEarned = 0
    for (const pair of q.pairs) {
      if (r.selections[pair.id] === pair.correctMatch) {
        pointsEarned++
      }
    }
    const isFullyCorrect = pointsEarned === maxPoints
    return { pointsEarned, maxPoints, isFullyCorrect }
  }

  // TypeScript exhaustiveness — should never reach here
  throw new Error('response kind mismatch')
}

/**
 * Aggregates scored question results into an attempt summary.
 *
 * **Invariant (caller responsibility):** This function must be called only with
 * results from *active* questions (`test_questions.is_active = true`). Inactive
 * questions must be filtered out by the caller before invoking this function —
 * they must not appear in `scored` and must not contribute to `maxScore`.
 *
 * When `maxScore === 0` (no active questions), `percentage` is 0 and
 * `isPassed` is `null` regardless of `passingScore`.
 *
 * @param scored - Array of per-question score results (active questions only).
 * @param passingScore - Minimum percentage (0–100) required to pass, or `null`
 *   if the test has no passing threshold.
 */
export function scoreAttempt(
  scored: { pointsEarned: number; maxPoints: number }[],
  passingScore: number | null,
): { score: number; maxScore: number; percentage: number; isPassed: boolean | null } {
  const score = scored.reduce((sum, q) => sum + q.pointsEarned, 0)
  const maxScore = scored.reduce((sum, q) => sum + q.maxPoints, 0)

  if (maxScore === 0) {
    return { score: 0, maxScore: 0, percentage: 0, isPassed: null }
  }

  const rawPercentage = (score / maxScore) * 100
  const percentage = Math.round(rawPercentage * 100) / 100

  const isPassed: boolean | null =
    passingScore === null ? null : percentage >= passingScore

  return { score, maxScore, percentage, isPassed }
}
