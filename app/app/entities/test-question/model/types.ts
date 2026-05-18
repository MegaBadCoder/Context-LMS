import type { TestQuestion, TestAnswerOption, TestMatchPair, QuestionType } from '~~/types/database.types'

export type ChoiceQuestion = TestQuestion & {
  type: 'single_choice' | 'multiple_choice'
  options: TestAnswerOption[]
}

export type MatchingQuestion = TestQuestion & {
  type: 'matching'
  pairs: TestMatchPair[]
}

export type QuestionWithChildren = ChoiceQuestion | MatchingQuestion
export type { QuestionType }
