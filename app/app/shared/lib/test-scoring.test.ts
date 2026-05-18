import { describe, it, expect } from 'vitest'
import { scoreQuestion, scoreAttempt } from './test-scoring'
import type { ScoringQuestion, ScoringResponse } from './test-scoring'

describe('scoreQuestion — single_choice', () => {
  const q: ScoringQuestion = {
    id: 'q1',
    type: 'single_choice',
    options: [
      { id: 'A', isCorrect: true },
      { id: 'B', isCorrect: false },
      { id: 'C', isCorrect: false },
    ],
  }

  it('correct option selected → pointsEarned:1, isFullyCorrect:true', () => {
    const r: ScoringResponse = { kind: 'single_choice', selectedOptionId: 'A' }
    expect(scoreQuestion(q, r)).toEqual({ pointsEarned: 1, maxPoints: 1, isFullyCorrect: true })
  })

  it('wrong option selected → pointsEarned:0, isFullyCorrect:false', () => {
    const r: ScoringResponse = { kind: 'single_choice', selectedOptionId: 'B' }
    expect(scoreQuestion(q, r)).toEqual({ pointsEarned: 0, maxPoints: 1, isFullyCorrect: false })
  })

  it('null selection → pointsEarned:0, isFullyCorrect:false', () => {
    const r: ScoringResponse = { kind: 'single_choice', selectedOptionId: null }
    expect(scoreQuestion(q, r)).toEqual({ pointsEarned: 0, maxPoints: 1, isFullyCorrect: false })
  })
})

describe('scoreQuestion — multiple_choice', () => {
  // 4 options: A,B correct; C,D incorrect
  const q: ScoringQuestion = {
    id: 'q2',
    type: 'multiple_choice',
    options: [
      { id: 'A', isCorrect: true },
      { id: 'B', isCorrect: true },
      { id: 'C', isCorrect: false },
      { id: 'D', isCorrect: false },
    ],
  }

  it('selected exactly correct A,B → pointsEarned:2, isFullyCorrect:true', () => {
    const r: ScoringResponse = { kind: 'multiple_choice', selectedOptionIds: ['A', 'B'] }
    expect(scoreQuestion(q, r)).toEqual({ pointsEarned: 2, maxPoints: 2, isFullyCorrect: true })
  })

  it('selected all 4 (spam) → pointsEarned:0 (c=2,w=2,|C|=2,k=4: 2−2·2/2=0)', () => {
    const r: ScoringResponse = { kind: 'multiple_choice', selectedOptionIds: ['A', 'B', 'C', 'D'] }
    expect(scoreQuestion(q, r)).toEqual({ pointsEarned: 0, maxPoints: 2, isFullyCorrect: false })
  })

  it('selected only A (partial, no wrong) → pointsEarned:1, isFullyCorrect:false', () => {
    const r: ScoringResponse = { kind: 'multiple_choice', selectedOptionIds: ['A'] }
    expect(scoreQuestion(q, r)).toEqual({ pointsEarned: 1, maxPoints: 2, isFullyCorrect: false })
  })

  it('selected A + wrong C → c=1,w=1,|C|=2,k=4: 1−1·2/2=0 → pointsEarned:0', () => {
    const r: ScoringResponse = { kind: 'multiple_choice', selectedOptionIds: ['A', 'C'] }
    expect(scoreQuestion(q, r)).toEqual({ pointsEarned: 0, maxPoints: 2, isFullyCorrect: false })
  })

  it('selected A,B + wrong C → c=2,w=1,|C|=2,k=4: 2−1·2/2=1 → pointsEarned:1, not fully correct', () => {
    const r: ScoringResponse = { kind: 'multiple_choice', selectedOptionIds: ['A', 'B', 'C'] }
    expect(scoreQuestion(q, r)).toEqual({ pointsEarned: 1, maxPoints: 2, isFullyCorrect: false })
  })

  it('empty selection → pointsEarned:0, isFullyCorrect:false', () => {
    const r: ScoringResponse = { kind: 'multiple_choice', selectedOptionIds: [] }
    expect(scoreQuestion(q, r)).toEqual({ pointsEarned: 0, maxPoints: 2, isFullyCorrect: false })
  })

  it('result never goes below 0 (clamped via Math.max)', () => {
    // w·|C|/(k-|C|) > c would normally go negative, but clamped to 0
    // e.g. selected only C,D (0 correct, 2 wrong): c=0, w=2 → 0 − 2·2/2 = -2 → clamped to 0
    const r: ScoringResponse = { kind: 'multiple_choice', selectedOptionIds: ['C', 'D'] }
    const result = scoreQuestion(q, r)
    expect(result.pointsEarned).toBeGreaterThanOrEqual(0)
    expect(result.pointsEarned).toBe(0)
  })

  it('edge case: all options correct (|C|===k) → division by zero defensive → pointsEarned:0', () => {
    const allCorrectQ: ScoringQuestion = {
      id: 'q-edge',
      type: 'multiple_choice',
      options: [
        { id: 'A', isCorrect: true },
        { id: 'B', isCorrect: true },
      ],
    }
    const r: ScoringResponse = { kind: 'multiple_choice', selectedOptionIds: ['A'] }
    const result = scoreQuestion(allCorrectQ, r)
    expect(result.pointsEarned).toBe(0)
    expect(result.maxPoints).toBe(2)
    expect(result.isFullyCorrect).toBe(false)
  })

  it('edge case: no options correct (|C|===0) → division by zero defensive → pointsEarned:0', () => {
    const noneCorrectQ: ScoringQuestion = {
      id: 'q-edge2',
      type: 'multiple_choice',
      options: [
        { id: 'A', isCorrect: false },
        { id: 'B', isCorrect: false },
      ],
    }
    const r: ScoringResponse = { kind: 'multiple_choice', selectedOptionIds: ['A'] }
    const result = scoreQuestion(noneCorrectQ, r)
    expect(result.pointsEarned).toBe(0)
    expect(result.maxPoints).toBe(0)
    expect(result.isFullyCorrect).toBe(false)
  })
})

describe('scoreQuestion — matching', () => {
  const q: ScoringQuestion = {
    id: 'q3',
    type: 'matching',
    pairs: [
      { id: 'p1', correctMatch: 'X' },
      { id: 'p2', correctMatch: 'Y' },
      { id: 'p3', correctMatch: 'Z' },
      { id: 'p4', correctMatch: 'W' },
    ],
  }

  it('all 4 correct → pointsEarned:4, isFullyCorrect:true', () => {
    const r: ScoringResponse = {
      kind: 'matching',
      selections: { p1: 'X', p2: 'Y', p3: 'Z', p4: 'W' },
    }
    expect(scoreQuestion(q, r)).toEqual({ pointsEarned: 4, maxPoints: 4, isFullyCorrect: true })
  })

  it('2 correct out of 4 → pointsEarned:2, isFullyCorrect:false', () => {
    const r: ScoringResponse = {
      kind: 'matching',
      selections: { p1: 'X', p2: 'Y', p3: 'WRONG', p4: 'WRONG' },
    }
    expect(scoreQuestion(q, r)).toEqual({ pointsEarned: 2, maxPoints: 4, isFullyCorrect: false })
  })

  it('empty selections → pointsEarned:0, isFullyCorrect:false', () => {
    const r: ScoringResponse = { kind: 'matching', selections: {} }
    expect(scoreQuestion(q, r)).toEqual({ pointsEarned: 0, maxPoints: 4, isFullyCorrect: false })
  })

  it('comparison is case-sensitive (no trim)', () => {
    const r: ScoringResponse = {
      kind: 'matching',
      selections: { p1: 'x', p2: 'Y', p3: 'Z', p4: 'W' }, // p1 lowercase 'x' should NOT match 'X'
    }
    expect(scoreQuestion(q, r)).toEqual({ pointsEarned: 3, maxPoints: 4, isFullyCorrect: false })
  })
})

describe('scoreQuestion — kind mismatch', () => {
  it('throws when question type and response kind do not match', () => {
    const q: ScoringQuestion = {
      id: 'q1',
      type: 'single_choice',
      options: [{ id: 'A', isCorrect: true }],
    }
    const r: ScoringResponse = { kind: 'multiple_choice', selectedOptionIds: [] }
    expect(() => scoreQuestion(q, r)).toThrow('response kind mismatch')
  })
})

describe('scoreAttempt', () => {
  it('basic case with passingScore=70 → isPassed:true', () => {
    const scored = [
      { pointsEarned: 1, maxPoints: 1 },
      { pointsEarned: 2, maxPoints: 2 },
      { pointsEarned: 0.5, maxPoints: 2 },
    ]
    const result = scoreAttempt(scored, 70)
    expect(result.score).toBe(3.5)
    expect(result.maxScore).toBe(5)
    expect(result.percentage).toBe(70)
    expect(result.isPassed).toBe(true)
  })

  it('same data with passingScore=80 → isPassed:false', () => {
    const scored = [
      { pointsEarned: 1, maxPoints: 1 },
      { pointsEarned: 2, maxPoints: 2 },
      { pointsEarned: 0.5, maxPoints: 2 },
    ]
    const result = scoreAttempt(scored, 80)
    expect(result.isPassed).toBe(false)
  })

  it('passingScore=null → isPassed:null', () => {
    const scored = [
      { pointsEarned: 1, maxPoints: 1 },
      { pointsEarned: 2, maxPoints: 2 },
      { pointsEarned: 0.5, maxPoints: 2 },
    ]
    const result = scoreAttempt(scored, null)
    expect(result.isPassed).toBeNull()
  })

  it('empty array → score:0, maxScore:0, percentage:0, isPassed:null', () => {
    const result = scoreAttempt([], 70)
    expect(result).toEqual({ score: 0, maxScore: 0, percentage: 0, isPassed: null })
  })

  it('percentage rounds to 2 decimals: 1/3 → 33.33', () => {
    const scored = [{ pointsEarned: 1, maxPoints: 3 }]
    const result = scoreAttempt(scored, null)
    expect(result.percentage).toBe(33.33)
    expect(result.isPassed).toBeNull()
  })

  it('maxScore=0 with non-null passingScore → isPassed:null (no questions)', () => {
    const result = scoreAttempt([], 50)
    expect(result.isPassed).toBeNull()
  })
})
