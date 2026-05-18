import type { ChoiceQuestion, MatchingQuestion, QuestionWithChildren } from '~/entities/test-question'

export type ValidationResult = { ok: true } | { ok: false; message: string }

export function validateSingleChoice(q: ChoiceQuestion): ValidationResult {
  if (!q.question_text.trim()) return { ok: false, message: 'Введите текст вопроса.' }
  if (q.options.length < 2 || q.options.length > 6)
    return { ok: false, message: 'От 2 до 6 вариантов.' }
  if (q.options.some((o) => !o.option_text.trim()))
    return { ok: false, message: 'Все варианты должны иметь текст.' }
  const correctCount = q.options.filter((o) => o.is_correct).length
  if (correctCount !== 1)
    return { ok: false, message: 'Ровно один вариант должен быть правильным.' }
  return { ok: true }
}

export function validateMultipleChoice(q: ChoiceQuestion): ValidationResult {
  if (!q.question_text.trim()) return { ok: false, message: 'Введите текст вопроса.' }
  if (q.options.length < 2 || q.options.length > 8)
    return { ok: false, message: 'От 2 до 8 вариантов.' }
  if (q.options.some((o) => !o.option_text.trim()))
    return { ok: false, message: 'Все варианты должны иметь текст.' }
  const correctCount = q.options.filter((o) => o.is_correct).length
  if (correctCount === 0) return { ok: false, message: 'Выберите хотя бы один правильный вариант.' }
  if (correctCount === q.options.length)
    return { ok: false, message: 'Должен быть хотя бы один неправильный вариант.' }
  return { ok: true }
}

export function validateMatching(q: MatchingQuestion): ValidationResult {
  if (!q.question_text.trim()) return { ok: false, message: 'Введите текст вопроса.' }
  if (q.pairs.length < 2 || q.pairs.length > 8)
    return { ok: false, message: 'От 2 до 8 пар.' }
  if (q.pairs.some((p) => !p.prompt_text.trim() || !p.match_text.trim()))
    return { ok: false, message: 'Все пары должны иметь оба текста.' }
  const matchTexts = q.pairs.map((p) => p.match_text)
  const uniqueMatchTexts = new Set(matchTexts)
  if (uniqueMatchTexts.size !== matchTexts.length)
    return { ok: false, message: 'Тексты правых частей пар должны быть уникальными.' }
  return { ok: true }
}

export function validateQuestion(q: QuestionWithChildren): ValidationResult {
  if (q.type === 'single_choice') return validateSingleChoice(q as ChoiceQuestion)
  if (q.type === 'multiple_choice') return validateMultipleChoice(q as ChoiceQuestion)
  return validateMatching(q as MatchingQuestion)
}
