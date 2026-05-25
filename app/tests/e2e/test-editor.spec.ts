import { test, expect, type Page, type Locator } from '@playwright/test'
import { gotoHydrated } from './helpers'

test.describe('Редактор теста: 3 типа вопросов', () => {
  test('создание теста и трёх вопросов разного типа', async ({ page }) => {
    test.setTimeout(30_000)

    // 1. Создаём свежий тест из /studio/tests/new
    await gotoHydrated(page, '/studio/tests/new')
    const testTitle = `E2E editor ${Date.now()}`
    await page.locator('#test-title').fill(testTitle)
    await page.getByRole('button', { name: 'Создать тест' }).click()

    // 2. Должны оказаться в редакторе конкретного теста
    await expect(page).toHaveURL(/\/studio\/tests\/[0-9a-f-]+/, { timeout: 10_000 })
    await page.waitForLoadState('networkidle')
    await expect(page.getByRole('button', { name: '+ Добавить вопрос' })).toBeVisible()

    // 3. Добавляем три вопроса.
    const q1 = `Single ${Date.now()}`
    await addSingleChoice(page, {
      questionText: q1,
      options: ['Альфа', 'Бета', 'Гамма'],
      correctIndex: 1, // правильным делаем «Бета» (по умолчанию правильный 0-й)
    })

    const q2 = `Multiple ${Date.now()}`
    await addMultipleChoice(page, {
      questionText: q2,
      options: ['Один', 'Два', 'Три'],
      correctIndexes: [0, 2], // первый и третий правильны, второй — нет
    })

    const q3 = `Matching ${Date.now()}`
    await addMatching(page, {
      questionText: q3,
      pairs: [
        { prompt: 'Москва', match: 'Россия' },
        { prompt: 'Париж', match: 'Франция' },
      ],
    })

    // 4. Все три текста вопросов отображаются в списке редактора.
    await expect(page.getByText(q1)).toBeVisible()
    await expect(page.getByText(q2)).toBeVisible()
    await expect(page.getByText(q3)).toBeVisible()
  })
})

// ------------------------------------------------------------
// Helpers (in-file, чтобы не плодить shared/* ради одной спеки)
// ------------------------------------------------------------

async function openAddQuestionDialog(
  page: Page,
  itemName: 'Один правильный' | 'Несколько правильных' | 'Сопоставление',
): Promise<Locator> {
  await page.getByRole('button', { name: '+ Добавить вопрос' }).click()
  await page.getByRole('menuitem', { name: itemName }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible({ timeout: 5_000 })
  return dialog
}

async function saveQuestionDialog(page: Page, dialog: Locator): Promise<void> {
  await dialog.getByRole('button', { name: 'Сохранить' }).click()
  // Диалог закрывается только после успешного store.save() + toast.success.
  await expect(dialog).toBeHidden({ timeout: 10_000 })
}

async function addSingleChoice(
  page: Page,
  input: { questionText: string; options: string[]; correctIndex: number },
): Promise<void> {
  const dialog = await openAddQuestionDialog(page, 'Один правильный')

  await dialog.locator('textarea[placeholder*="Введите текст вопроса"]').fill(input.questionText)

  // insert-empty уже создаёт 2 пустые опции. Если нужно больше — добавляем.
  while ((await dialog.locator('input[type="radio"]').count()) < input.options.length) {
    await dialog.getByRole('button', { name: '+ Добавить вариант' }).click()
  }

  for (let i = 0; i < input.options.length; i++) {
    await dialog.locator(`input[placeholder="Вариант ${i + 1}"]`).fill(input.options[i]!)
  }

  // Выставляем правильный вариант через клик по radio.
  await dialog.locator('input[type="radio"]').nth(input.correctIndex).check()

  await saveQuestionDialog(page, dialog)
}

async function addMultipleChoice(
  page: Page,
  input: { questionText: string; options: string[]; correctIndexes: number[] },
): Promise<void> {
  const dialog = await openAddQuestionDialog(page, 'Несколько правильных')

  await dialog.locator('textarea[placeholder*="Введите текст вопроса"]').fill(input.questionText)

  // У multiple_choice insert-empty создаёт 3 опции. При желании дополним.
  while ((await dialog.locator('button[role="checkbox"]').count()) < input.options.length) {
    await dialog.getByRole('button', { name: '+ Добавить вариант' }).click()
  }

  for (let i = 0; i < input.options.length; i++) {
    await dialog.locator(`input[placeholder="Вариант ${i + 1}"]`).fill(input.options[i]!)
  }

  const checkboxes = dialog.locator('button[role="checkbox"]')
  const correctSet = new Set(input.correctIndexes)
  const total = await checkboxes.count()
  for (let i = 0; i < total; i++) {
    const cb = checkboxes.nth(i)
    const checked = (await cb.getAttribute('aria-checked')) === 'true'
    const shouldBeChecked = correctSet.has(i)
    if (checked !== shouldBeChecked) await cb.click()
  }

  await saveQuestionDialog(page, dialog)
}

async function addMatching(
  page: Page,
  input: { questionText: string; pairs: { prompt: string; match: string }[] },
): Promise<void> {
  const dialog = await openAddQuestionDialog(page, 'Сопоставление')

  await dialog.locator('textarea[placeholder*="Введите текст вопроса"]').fill(input.questionText)

  // insert-empty создаёт 2 пустые пары. При необходимости добавим ещё.
  while (
    (await dialog.locator('input[placeholder^="Элемент "]').count()) < input.pairs.length
  ) {
    await dialog.getByRole('button', { name: '+ Добавить пару' }).click()
  }

  for (let i = 0; i < input.pairs.length; i++) {
    await dialog.locator(`input[placeholder="Элемент ${i + 1}"]`).fill(input.pairs[i]!.prompt)
    await dialog
      .locator(`input[placeholder="Соответствие ${i + 1}"]`)
      .fill(input.pairs[i]!.match)
  }

  await saveQuestionDialog(page, dialog)
}
