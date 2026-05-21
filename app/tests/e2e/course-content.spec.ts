import { test, expect, type Page } from '@playwright/test'
import { gotoHydrated } from './helpers'

/**
 * Создаёт новый курс через UI и возвращает courseId из URL.
 */
async function createCourse(page: Page, title: string): Promise<string> {
  await gotoHydrated(page, '/studio/courses')
  await page.getByRole('button', { name: /Новый курс/ }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await dialog.locator('input').first().fill(title)
  await dialog.getByRole('button', { name: /Создать/ }).click()
  await expect(page).toHaveURL(/\/studio\/courses\/[0-9a-f-]+/, { timeout: 10_000 })
  await page.waitForLoadState('networkidle')
  const url = page.url()
  const match = url.match(/\/studio\/courses\/([0-9a-f-]+)/)
  if (!match) throw new Error(`Не удалось получить courseId из URL: ${url}`)
  return match[1]
}

test.describe('Содержание курса: модули и уроки', () => {
  test('создание модуля inline', async ({ page }) => {
    const consoleErrors: string[] = []
    page.on('pageerror', (err) => consoleErrors.push(err.message))

    const courseId = await createCourse(page, `E2E курс ${Date.now()}`)
    await gotoHydrated(page, `/studio/courses/${courseId}`)

    const sectionTitle = `E2E модуль ${Date.now()}`
    const sectionInput = page.getByPlaceholder('Название нового модуля')
    await expect(sectionInput).toBeVisible()
    await sectionInput.fill(sectionTitle)
    await sectionInput.press('Enter')

    // SectionRow с этим title должен появиться
    await expect(page.getByText(sectionTitle).first()).toBeVisible({ timeout: 8_000 })

    expect(consoleErrors, `Консольные ошибки: ${consoleErrors.join('\n')}`).toHaveLength(0)
  })

  test('создание урока внутри модуля inline и переход на страницу урока', async ({ page }) => {
    const courseId = await createCourse(page, `E2E курс ${Date.now()}`)
    await gotoHydrated(page, `/studio/courses/${courseId}`)

    // Создаём модуль
    const sectionTitle = `E2E модуль ${Date.now()}`
    const sectionInput = page.getByPlaceholder('Название нового модуля')
    await sectionInput.fill(sectionTitle)
    await sectionInput.press('Enter')
    await expect(page.getByText(sectionTitle).first()).toBeVisible({ timeout: 8_000 })

    // Создаём урок
    const lessonTitle = `E2E урок ${Date.now()}`
    const lessonInput = page.getByPlaceholder('Название нового урока').first()
    await expect(lessonInput).toBeVisible()
    await lessonInput.fill(lessonTitle)
    await lessonInput.press('Enter')

    // LessonRow должен появиться
    await expect(page.getByText(lessonTitle).first()).toBeVisible({ timeout: 8_000 })

    // Клик по LessonRow body → переход на /studio/courses/.../lessons/.../edit
    await page.getByText(lessonTitle).first().click()
    await expect(page).toHaveURL(/\/studio\/courses\/[0-9a-f-]+\/lessons\/[0-9a-f-]+\/edit/, {
      timeout: 10_000,
    })
  })

  test('переименование модуля через dropdown', async ({ page }) => {
    const courseId = await createCourse(page, `E2E курс ${Date.now()}`)
    await gotoHydrated(page, `/studio/courses/${courseId}`)

    // Создаём модуль
    const sectionTitle = `E2E модуль ${Date.now()}`
    const sectionInput = page.getByPlaceholder('Название нового модуля')
    await sectionInput.fill(sectionTitle)
    await sectionInput.press('Enter')
    await expect(page.getByText(sectionTitle).first()).toBeVisible({ timeout: 8_000 })

    // Открываем dropdown модуля (кнопка с MoreHorizontal, aria-label «Действия с модулем»)
    await page.getByRole('button', { name: /Действия с модулем/ }).first().click()
    await page.getByRole('menuitem', { name: /Переименовать/ }).click()

    // Dialog переименования
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()

    const newTitle = `E2E переименованный ${Date.now()}`
    const titleInput = dialog.locator('input').first()
    await titleInput.clear()
    await titleInput.fill(newTitle)
    await dialog.getByRole('button', { name: /Сохранить/ }).click()

    // Обновлённый title должен появиться
    await expect(page.getByText(newTitle).first()).toBeVisible({ timeout: 8_000 })
    // Старый title исчез
    await expect(page.getByText(sectionTitle)).toHaveCount(0)
  })

  test('удаление урока через dropdown', async ({ page }) => {
    const courseId = await createCourse(page, `E2E курс ${Date.now()}`)
    await gotoHydrated(page, `/studio/courses/${courseId}`)

    // Создаём модуль
    const sectionTitle = `E2E модуль ${Date.now()}`
    await page.getByPlaceholder('Название нового модуля').fill(sectionTitle)
    await page.getByPlaceholder('Название нового модуля').press('Enter')
    await expect(page.getByText(sectionTitle).first()).toBeVisible({ timeout: 8_000 })

    // Создаём урок
    const lessonTitle = `E2E урок ${Date.now()}`
    const lessonInput = page.getByPlaceholder('Название нового урока').first()
    await lessonInput.fill(lessonTitle)
    await lessonInput.press('Enter')
    await expect(page.getByText(lessonTitle).first()).toBeVisible({ timeout: 8_000 })

    // Открываем dropdown урока
    await page.getByRole('button', { name: /Действия с уроком/ }).first().click()
    await page.getByRole('menuitem', { name: /Удалить/ }).click()

    // AlertDialog — подтверждаем
    const alertDialog = page.getByRole('alertdialog')
    await expect(alertDialog).toBeVisible()
    await alertDialog.getByRole('button', { name: 'Удалить', exact: true }).click()

    // LessonRow исчез
    await expect(page.getByText(lessonTitle)).toHaveCount(0, { timeout: 8_000 })
  })

  test('удаление модуля с уроками — confirm показывает count', async ({ page }) => {
    const courseId = await createCourse(page, `E2E курс ${Date.now()}`)
    await gotoHydrated(page, `/studio/courses/${courseId}`)

    // Создаём модуль
    const sectionTitle = `E2E модуль ${Date.now()}`
    await page.getByPlaceholder('Название нового модуля').fill(sectionTitle)
    await page.getByPlaceholder('Название нового модуля').press('Enter')
    await expect(page.getByText(sectionTitle).first()).toBeVisible({ timeout: 8_000 })

    // Создаём 2 урока
    const lessonInput = page.getByPlaceholder('Название нового урока').first()
    const lesson1 = `E2E урок-1 ${Date.now()}`
    await lessonInput.fill(lesson1)
    await lessonInput.press('Enter')
    await expect(page.getByText(lesson1).first()).toBeVisible({ timeout: 8_000 })

    // Небольшая задержка между созданиями чтобы гарантировать уникальность slug
    await page.waitForTimeout(100)

    const lesson2 = `E2E урок-2 ${Date.now()}`
    await page.getByPlaceholder('Название нового урока').first().fill(lesson2)
    await page.getByPlaceholder('Название нового урока').first().press('Enter')
    await expect(page.getByText(lesson2).first()).toBeVisible({ timeout: 8_000 })

    // Открываем dropdown модуля → Удалить
    await page.getByRole('button', { name: /Действия с модулем/ }).first().click()
    await page.getByRole('menuitem', { name: /Удалить/ }).click()

    // AlertDialog должен содержать «(2)» (или просто «2»)
    const alertDialog = page.getByRole('alertdialog')
    await expect(alertDialog).toBeVisible()
    await expect(alertDialog).toContainText(/\(2\)|2 урок/)

    // Подтверждаем
    await alertDialog.getByRole('button', { name: 'Удалить', exact: true }).click()

    // Модуль и уроки исчезли
    await expect(page.getByText(sectionTitle)).toHaveCount(0, { timeout: 8_000 })
    await expect(page.getByText(lesson1)).toHaveCount(0)
    await expect(page.getByText(lesson2)).toHaveCount(0)
  })
})
