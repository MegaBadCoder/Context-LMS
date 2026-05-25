import { test, expect } from '@playwright/test'
import { gotoHydrated } from './helpers'

test.describe('Студия тестов: библиотека', () => {
  test('страница /studio/tests открывается без неотловленных ошибок', async ({ page }) => {
    const consoleErrors: string[] = []
    page.on('pageerror', (err) => consoleErrors.push(err.message))
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text())
    })

    await gotoHydrated(page, '/studio/tests')
    await expect(page.getByRole('button', { name: 'Создать папку' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Создать тест' })).toBeVisible()

    const authErr = consoleErrors.find((e) => e.includes('Пользователь не авторизован'))
    expect(authErr, `Найдена ошибка авторизации: ${authErr}`).toBeUndefined()
  })

  test('создание папки в корне', async ({ page }) => {
    await gotoHydrated(page, '/studio/tests')
    const uniqueName = `E2E папка ${Date.now()}`

    await page.getByRole('button', { name: 'Создать папку' }).click()
    await page.locator('#folder-name').fill(uniqueName)
    await page.getByRole('dialog').getByRole('button', { name: 'Создать' }).click()

    await expect(page.getByText(uniqueName).first()).toBeVisible({ timeout: 5_000 })
  })

  test('создание теста через /studio/tests/new', async ({ page }) => {
    await gotoHydrated(page, '/studio/tests')
    const uniqueTitle = `E2E тест ${Date.now()}`

    await page.getByRole('link', { name: 'Создать тест' }).click()
    await expect(page).toHaveURL(/\/studio\/tests\/new/)
    await page.waitForLoadState('networkidle')

    await page.locator('#test-title').fill(uniqueTitle)
    await page.getByRole('button', { name: 'Создать тест' }).click()

    await expect(page).toHaveURL(/\/studio\/tests\/[0-9a-f-]+/, { timeout: 10_000 })
  })
})
