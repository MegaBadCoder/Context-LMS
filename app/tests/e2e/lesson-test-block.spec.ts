import { test, expect, type Page } from '@playwright/test'
import { gotoHydrated } from './helpers'

/**
 * Создаёт курс, модуль, урок и тест через UI.
 * Возвращает { courseId, lessonId, testId, testTitle }.
 */
async function createLessonAndTest(
  page: Page,
  baseTitle: string,
): Promise<{ courseId: string; lessonId: string; testId: string; testTitle: string }> {
  const ts = Date.now()

  // 1. Создаём курс
  await gotoHydrated(page, '/studio/courses')
  await page.getByRole('button', { name: /Новый курс/ }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await dialog.locator('input').first().fill(`${baseTitle} курс ${ts}`)
  await dialog.getByRole('button', { name: /Создать/ }).click()
  await expect(page).toHaveURL(/\/studio\/courses\/[0-9a-f-]+/, { timeout: 10_000 })
  await page.waitForLoadState('networkidle')

  const courseUrl = page.url()
  const courseMatch = courseUrl.match(/\/studio\/courses\/([0-9a-f-]+)/)
  if (!courseMatch) throw new Error(`Не удалось получить courseId из URL: ${courseUrl}`)
  const courseId = courseMatch[1]

  // 2. Создаём модуль
  const sectionTitle = `${baseTitle} модуль ${ts}`
  const sectionInput = page.getByPlaceholder('Название нового модуля')
  await expect(sectionInput).toBeVisible()
  await sectionInput.fill(sectionTitle)
  await sectionInput.press('Enter')
  await expect(page.getByText(sectionTitle).first()).toBeVisible({ timeout: 8_000 })

  // 3. Создаём урок
  const lessonTitle = `${baseTitle} урок ${ts}`
  const lessonInput = page.getByPlaceholder('Название нового урока').first()
  await expect(lessonInput).toBeVisible()
  await lessonInput.fill(lessonTitle)
  await lessonInput.press('Enter')
  await expect(page.getByText(lessonTitle).first()).toBeVisible({ timeout: 8_000 })

  // 4. Открываем урок
  await page.getByText(lessonTitle).first().click()
  await expect(page).toHaveURL(/\/studio\/courses\/[0-9a-f-]+\/lessons\/[0-9a-f-]+\/edit/, {
    timeout: 10_000,
  })
  await page.waitForLoadState('networkidle')

  const lessonUrl = page.url()
  const lessonMatch = lessonUrl.match(/\/lessons\/([0-9a-f-]+)\/edit/)
  if (!lessonMatch) throw new Error(`Не удалось получить lessonId из URL: ${lessonUrl}`)
  const lessonId = lessonMatch[1]

  // 5. Создаём тест в студии
  const testTitle = `E2E тест ${baseTitle} ${ts}`
  await gotoHydrated(page, '/studio/tests/new')
  await page.locator('#test-title').fill(testTitle)
  await page.getByRole('button', { name: 'Создать тест' }).click()
  await expect(page).toHaveURL(/\/studio\/tests\/[0-9a-f-]+/, { timeout: 10_000 })
  await page.waitForLoadState('networkidle')

  const testUrl = page.url()
  const testMatch = testUrl.match(/\/studio\/tests\/([0-9a-f-]+)/)
  if (!testMatch) throw new Error(`Не удалось получить testId из URL: ${testUrl}`)
  const testId = testMatch[1]

  // 6. Возвращаемся на страницу редактора урока
  await gotoHydrated(page, `/studio/courses/${courseId}/lessons/${lessonId}/edit`)
  await page.waitForLoadState('networkidle')

  return { courseId, lessonId, testId, testTitle }
}

test.describe('Inline test_block', () => {
  test('Вставить тест через slash меню', async ({ page }) => {
    test.setTimeout(60_000)

    const { courseId, lessonId, testTitle } = await createLessonAndTest(page, 'SlashInsert')

    await gotoHydrated(page, `/studio/courses/${courseId}/lessons/${lessonId}/edit`)
    const editor = page.locator('.ProseMirror')
    await expect(editor).toBeVisible({ timeout: 8_000 })

    // Нажимаем / для вызова slash меню
    await editor.click()
    await page.keyboard.type('/')

    // Ждём появления slash меню и кликаем «Вставить тест»
    await expect(page.getByRole('button', { name: 'Вставить тест' })).toBeVisible({ timeout: 5_000 })
    await page.getByRole('button', { name: 'Вставить тест' }).click()

    // InsertTestDialog должен открыться
    const insertDialog = page.getByRole('dialog')
    await expect(insertDialog).toBeVisible({ timeout: 5_000 })

    // Ищем тест по названию и нажимаем «Вставить»
    await expect(insertDialog.getByText(testTitle)).toBeVisible({ timeout: 8_000 })
    await insertDialog
      .locator('.flex.items-center.justify-between', { hasText: testTitle })
      .getByRole('button', { name: 'Вставить' })
      .click()

    // Диалог закрывается
    await expect(insertDialog).toBeHidden({ timeout: 8_000 })

    // В редакторе появился test_block с названием теста
    await expect(page.locator('[data-type="test-block"]')).toBeVisible({ timeout: 8_000 })
    await expect(page.locator('[data-type="test-block"]').getByText(testTitle)).toBeVisible()
  })

  test('Гейт-Switch toggle сохраняется', async ({ page }) => {
    test.setTimeout(60_000)

    const { courseId, lessonId, testTitle } = await createLessonAndTest(page, 'GateSwitch')

    await gotoHydrated(page, `/studio/courses/${courseId}/lessons/${lessonId}/edit`)
    const editor = page.locator('.ProseMirror')
    await expect(editor).toBeVisible({ timeout: 8_000 })

    // Вставляем тест через slash меню
    await editor.click()
    await page.keyboard.type('/')
    await expect(page.getByRole('button', { name: 'Вставить тест' })).toBeVisible({ timeout: 5_000 })
    await page.getByRole('button', { name: 'Вставить тест' }).click()
    const insertDialog = page.getByRole('dialog')
    await expect(insertDialog).toBeVisible({ timeout: 5_000 })
    await expect(insertDialog.getByText(testTitle)).toBeVisible({ timeout: 8_000 })
    await insertDialog
      .locator('.flex.items-center.justify-between', { hasText: testTitle })
      .getByRole('button', { name: 'Вставить' })
      .click()
    await expect(insertDialog).toBeHidden({ timeout: 8_000 })
    await expect(page.locator('[data-type="test-block"]')).toBeVisible({ timeout: 8_000 })

    // Switch должен быть выключен изначально
    const switchEl = page.locator('[data-type="test-block"] [role="switch"]')
    await expect(switchEl).toBeVisible()
    await expect(switchEl).toHaveAttribute('data-state', 'unchecked')

    // Включаем switch
    await switchEl.click()
    await expect(switchEl).toHaveAttribute('data-state', 'checked', { timeout: 3_000 })

    // Ждём автосохранения (дебаунс ~1500мс + запас)
    await page.waitForTimeout(2500)

    // Перезагружаем страницу
    await gotoHydrated(page, `/studio/courses/${courseId}/lessons/${lessonId}/edit`)
    await expect(page.locator('[data-type="test-block"]')).toBeVisible({ timeout: 8_000 })

    // Switch должен быть в состоянии ON
    await expect(
      page.locator('[data-type="test-block"] [role="switch"]'),
    ).toHaveAttribute('data-state', 'checked', { timeout: 5_000 })
  })

  test('Удаление test_block через кнопку', async ({ page }) => {
    test.setTimeout(60_000)

    const { courseId, lessonId, testTitle } = await createLessonAndTest(page, 'DeleteBlock')

    await gotoHydrated(page, `/studio/courses/${courseId}/lessons/${lessonId}/edit`)
    const editor = page.locator('.ProseMirror')
    await expect(editor).toBeVisible({ timeout: 8_000 })

    // Вставляем тест через slash меню
    await editor.click()
    await page.keyboard.type('/')
    await expect(page.getByRole('button', { name: 'Вставить тест' })).toBeVisible({ timeout: 5_000 })
    await page.getByRole('button', { name: 'Вставить тест' }).click()
    const insertDialog = page.getByRole('dialog')
    await expect(insertDialog).toBeVisible({ timeout: 5_000 })
    await expect(insertDialog.getByText(testTitle)).toBeVisible({ timeout: 8_000 })
    await insertDialog
      .locator('.flex.items-center.justify-between', { hasText: testTitle })
      .getByRole('button', { name: 'Вставить' })
      .click()
    await expect(insertDialog).toBeHidden({ timeout: 8_000 })
    await expect(page.locator('[data-type="test-block"]')).toBeVisible({ timeout: 8_000 })

    // Ждём сохранения вставки
    await page.waitForTimeout(2000)

    // Нажимаем кнопку удаления
    await page
      .locator('[data-type="test-block"]')
      .getByRole('button', { name: 'Удалить тест из урока' })
      .click()

    // test_block должен исчезнуть
    await expect(page.locator('[data-type="test-block"]')).toHaveCount(0)

    // Ждём автосохранения
    await page.waitForTimeout(2500)

    // Перезагружаем — test_block не должен появиться снова
    await gotoHydrated(page, `/studio/courses/${courseId}/lessons/${lessonId}/edit`)
    await expect(page.locator('[data-type="test-block"]')).toHaveCount(0, { timeout: 5_000 })
  })

  test('Settings popover: изменение passing_score сохраняется', async ({ page }) => {
    test.setTimeout(60_000)

    const { courseId, lessonId, testTitle } = await createLessonAndTest(page, 'SettingsPopover')

    await gotoHydrated(page, `/studio/courses/${courseId}/lessons/${lessonId}/edit`)
    const editor = page.locator('.ProseMirror')
    await expect(editor).toBeVisible({ timeout: 8_000 })

    // Вставляем тест через slash меню
    await editor.click()
    await page.keyboard.type('/')
    await expect(page.getByRole('button', { name: 'Вставить тест' })).toBeVisible({ timeout: 5_000 })
    await page.getByRole('button', { name: 'Вставить тест' }).click()
    const insertDialog = page.getByRole('dialog')
    await expect(insertDialog).toBeVisible({ timeout: 5_000 })
    await expect(insertDialog.getByText(testTitle)).toBeVisible({ timeout: 8_000 })
    await insertDialog
      .locator('.flex.items-center.justify-between', { hasText: testTitle })
      .getByRole('button', { name: 'Вставить' })
      .click()
    await expect(insertDialog).toBeHidden({ timeout: 8_000 })
    await expect(page.locator('[data-type="test-block"]')).toBeVisible({ timeout: 8_000 })

    // Ждём пока assignment загрузится в store
    await page.waitForTimeout(1000)

    // Открываем Settings popover
    await page
      .locator('[data-type="test-block"]')
      .getByRole('button', { name: 'Настройки теста' })
      .click()

    // Поле «Проходной балл» должно быть видно
    const passingScoreInput = page.getByLabel('Проходной балл (%)')
    await expect(passingScoreInput).toBeVisible({ timeout: 5_000 })

    // Очищаем поле и вводим 80
    await passingScoreInput.clear()
    await passingScoreInput.fill('80')

    // Blur — триггерим saveSettings
    await passingScoreInput.press('Tab')

    // Ждём сохранения (DB round-trip)
    await page.waitForTimeout(1000)

    // Перезагружаем страницу
    await gotoHydrated(page, `/studio/courses/${courseId}/lessons/${lessonId}/edit`)
    await expect(page.locator('[data-type="test-block"]')).toBeVisible({ timeout: 8_000 })

    // Ждём пока assignment загрузится
    await page.waitForTimeout(1000)

    // Открываем Settings popover снова
    await page
      .locator('[data-type="test-block"]')
      .getByRole('button', { name: 'Настройки теста' })
      .click()

    // Проверяем что значение сохранилось
    await expect(page.getByLabel('Проходной балл (%)')).toHaveValue('80', { timeout: 5_000 })
  })
})
