import type { TestAttempt, TestAttemptAnswer } from '~~/types/database.types'
export type { TestAttempt, TestAttemptAnswer }
export type { ScoringResponse as ResponseData } from '~/shared/lib/test-scoring'

export type AttemptWithMeta = TestAttempt & {
  testTitle: string
  testShuffleQuestions: boolean
}
