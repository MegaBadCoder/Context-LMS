import { test, expect, type Page } from '@playwright/test'
import { gotoHydrated } from './helpers'

/**
 * Создаёт курс, модуль и урок через UI.
 * Возвращает { courseId, lessonId } из финального URL /…/lessons/<lessonId>/edit.
 */
async function createLesson(
  page: Page,
  courseTitle: string,
): Promise<{ courseId: string; lessonId: string }> {
  // 1. Создаём курс
  await gotoHydrated(page, '/studio/courses')
  await page.getByRole('button', { name: /Новый курс/ }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await dialog.locator('input').first().fill(courseTitle)
  await dialog.getByRole('button', { name: /Создать/ }).click()
  await expect(page).toHaveURL(/\/studio\/courses\/[0-9a-f-]+/, { timeout: 10_000 })
  await page.waitForLoadState('networkidle')

  const courseUrl = page.url()
  const courseMatch = courseUrl.match(/\/studio\/courses\/([0-9a-f-]+)/)
  if (!courseMatch) throw new Error(`Не удалось получить courseId из URL: ${courseUrl}`)
  const courseId = courseMatch[1]

  // 2. Создаём модуль
  const sectionTitle = `E2E модуль ${Date.now()}`
  const sectionInput = page.getByPlaceholder('Название нового модуля')
  await expect(sectionInput).toBeVisible()
  await sectionInput.fill(sectionTitle)
  await sectionInput.press('Enter')
  await expect(page.getByText(sectionTitle).first()).toBeVisible({ timeout: 8_000 })

  // 3. Создаём урок
  const lessonTitle = `E2E урок ${Date.now()}`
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

  return { courseId, lessonId }
}

test.describe('Редактор урока', () => {
  test('страница редактора открывается без ошибок', async ({ page }) => {
    const consoleErrors: string[] = []
    page.on('pageerror', (err) => consoleErrors.push(err.message))

    const { courseId, lessonId } = await createLesson(page, `E2E курс редактор ${Date.now()}`)

    // Переходим на edit-страницу и ждём гидрации
    await gotoHydrated(page, `/studio/courses/${courseId}/lessons/${lessonId}/edit`)

    // Breadcrumb
    await expect(page.getByRole('link', { name: /← К курсу/ })).toBeVisible()

    // Input с title урока
    await expect(page.locator('input[placeholder="Название урока"]')).toBeVisible()

    // Switch публикации
    await expect(page.locator('#publish-toggle')).toBeVisible()

    // ProseMirror editor content
    await expect(page.locator('.ProseMirror')).toBeVisible({ timeout: 8_000 })

    expect(consoleErrors, `Консольные ошибки: ${consoleErrors.join('\n')}`).toHaveLength(0)
  })

  test('набор текста и автосохранение', async ({ page }) => {
    const { courseId, lessonId } = await createLesson(page, `E2E курс автосохр ${Date.now()}`)
    await gotoHydrated(page, `/studio/courses/${courseId}/lessons/${lessonId}/edit`)

    const editor = page.locator('.ProseMirror')
    await expect(editor).toBeVisible({ timeout: 8_000 })

    // Вводим текст
    await editor.click()
    await page.keyboard.type('Тестовый текст')

    // Ждём дебаунс (1500мс) + запас на round-trip
    await page.waitForTimeout(2500)

    // Перезагружаем и проверяем сохранение
    await gotoHydrated(page, `/studio/courses/${courseId}/lessons/${lessonId}/edit`)
    await expect(page.locator('.ProseMirror')).toContainText('Тестовый текст', { timeout: 8_000 })
  })

  test('Markdown shortcut H1: # + space → heading', async ({ page }) => {
    const { courseId, lessonId } = await createLesson(page, `E2E курс H1 ${Date.now()}`)
    await gotoHydrated(page, `/studio/courses/${courseId}/lessons/${lessonId}/edit`)

    const editor = page.locator('.ProseMirror')
    await expect(editor).toBeVisible({ timeout: 8_000 })

    // Markdown shortcut: "# " → H1
    await editor.click()
    await page.keyboard.type('# Заголовок')

    // StarterKit конвертирует после пробела за '# '
    await expect(page.locator('.ProseMirror h1')).toContainText('Заголовок', { timeout: 5_000 })

    // Ждём автосохранение
    await page.waitForTimeout(2500)

    // Перезагружаем — H1 сохранился
    await gotoHydrated(page, `/studio/courses/${courseId}/lessons/${lessonId}/edit`)
    await expect(page.locator('.ProseMirror h1')).toContainText('Заголовок', { timeout: 8_000 })
  })

  test('toggle Опубликовать сохраняется', async ({ page }) => {
    const { courseId, lessonId } = await createLesson(page, `E2E курс публ ${Date.now()}`)
    await gotoHydrated(page, `/studio/courses/${courseId}/lessons/${lessonId}/edit`)

    // Проверяем начальное состояние (не опубликован)
    const switchEl = page.locator('#publish-toggle')
    await expect(switchEl).toBeVisible()
    await expect(switchEl).toHaveAttribute('data-state', 'unchecked')

    // Кликаем по переключателю
    await switchEl.click()

    // Ждём сохранения
    await page.waitForTimeout(800)

    // Перезагружаем и проверяем
    await gotoHydrated(page, `/studio/courses/${courseId}/lessons/${lessonId}/edit`)
    await expect(page.locator('#publish-toggle')).toHaveAttribute('data-state', 'checked', {
      timeout: 8_000,
    })
  })

  test('inline-edit title в header сохраняется', async ({ page }) => {
    const { courseId, lessonId } = await createLesson(page, `E2E курс title ${Date.now()}`)
    await gotoHydrated(page, `/studio/courses/${courseId}/lessons/${lessonId}/edit`)

    const titleInput = page.locator('input[placeholder="Название урока"]')
    await expect(titleInput).toBeVisible()

    // Очищаем и вводим новое название
    await titleInput.fill('')
    await titleInput.fill('Новое название урока')

    // Blur через Tab — триггерит onTitleBlur
    await titleInput.press('Tab')

    // Ждём сохранения
    await page.waitForTimeout(800)

    // Перезагружаем и проверяем
    await gotoHydrated(page, `/studio/courses/${courseId}/lessons/${lessonId}/edit`)
    await expect(page.locator('input[placeholder="Название урока"]')).toHaveValue(
      'Новое название урока',
      { timeout: 8_000 },
    )
  })
})
