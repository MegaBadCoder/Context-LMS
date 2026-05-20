import { test, expect } from '@playwright/test'
import { gotoHydrated } from './helpers'

test.describe('Студия курсов: библиотека', () => {
  test('страница /studio/courses открывается без неотловленных ошибок', async ({ page }) => {
    const consoleErrors: string[] = []
    page.on('pageerror', (err) => consoleErrors.push(err.message))
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text())
    })

    await gotoHydrated(page, '/studio/courses')
    await expect(page.getByRole('heading', { name: 'Курсы' })).toBeVisible()
    await expect(page.getByRole('button', { name: /Новый курс/ })).toBeVisible()

    const authErr = consoleErrors.find((e) => e.includes('Пользователь не авторизован'))
    expect(authErr, `Найдена ошибка авторизации: ${authErr}`).toBeUndefined()
    expect(consoleErrors, `Консольные ошибки: ${consoleErrors.join('\n')}`).toHaveLength(0)
  })

  test('создание курса через диалог и редактирование', async ({ page }) => {
    await gotoHydrated(page, '/studio/courses')
    const uniqueTitle = `E2E курс ${Date.now()}`

    await page.getByRole('button', { name: /Новый курс/ }).click()

    // Диалог должен открыться с полями title и slug
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()

    // Title → slug должен авто-генерироваться
    await dialog.locator('input').first().fill(uniqueTitle)
    const slugInput = dialog.locator('input').nth(1)
    await expect(slugInput).not.toHaveValue('') // auto-slug заполнился
    const generatedSlug = await slugInput.inputValue()
    expect(generatedSlug).toMatch(/^[a-z0-9-]+$/)

    // Submit
    await dialog.getByRole('button', { name: /Создать/ }).click()

    // Редирект на /studio/courses/<uuid>
    await expect(page).toHaveURL(/\/studio\/courses\/[0-9a-f-]+/, { timeout: 10_000 })
    await page.waitForLoadState('networkidle')

    // На edit-странице должно быть название и кнопка «Удалить курс»
    await expect(page.getByText(uniqueTitle).first()).toBeVisible()
    await expect(page.getByRole('button', { name: /Удалить курс/ })).toBeVisible()
    await expect(page.getByText(/Phase 3|Содержание курса/i).first()).toBeVisible()
  })

  test('создание дубликата slug показывает ошибку', async ({ page }) => {
    await gotoHydrated(page, '/studio/courses')
    const sharedSlug = `e2e-dup-${Date.now()}`

    // Первый курс с таким slug — успех
    await page.getByRole('button', { name: /Новый курс/ }).click()
    let dialog = page.getByRole('dialog')
    await dialog.locator('input').first().fill('Первый дубликат')
    await dialog.locator('input').nth(1).fill(sharedSlug)
    await dialog.getByRole('button', { name: /Создать/ }).click()
    await expect(page).toHaveURL(/\/studio\/courses\/[0-9a-f-]+/, { timeout: 10_000 })

    // Возвращаемся в библиотеку, создаём второй курс с тем же slug
    await gotoHydrated(page, '/studio/courses')
    await page.getByRole('button', { name: /Новый курс/ }).click()
    dialog = page.getByRole('dialog')
    await dialog.locator('input').first().fill('Второй дубликат')
    await dialog.locator('input').nth(1).fill(sharedSlug)
    await dialog.getByRole('button', { name: /Создать/ }).click()

    // Должен появиться toast с ошибкой про занятый адрес
    await expect(page.getByText(/уже занят|already exists|23505/i).first()).toBeVisible({
      timeout: 5_000,
    })
    // Диалог должен остаться открытым (создание не прошло)
    await expect(dialog).toBeVisible()
  })

  test('удаление курса возвращает в библиотеку', async ({ page }) => {
    await gotoHydrated(page, '/studio/courses')
    const uniqueTitle = `E2E удаление ${Date.now()}`

    // Создание
    await page.getByRole('button', { name: /Новый курс/ }).click()
    const dialog = page.getByRole('dialog')
    await dialog.locator('input').first().fill(uniqueTitle)
    await dialog.getByRole('button', { name: /Создать/ }).click()
    await expect(page).toHaveURL(/\/studio\/courses\/[0-9a-f-]+/, { timeout: 10_000 })
    await page.waitForLoadState('networkidle')

    // Удаление
    await page.getByRole('button', { name: 'Удалить курс' }).click()
    const alertDialog = page.getByRole('alertdialog')
    await expect(alertDialog).toBeVisible()
    await alertDialog.getByRole('button', { name: 'Удалить', exact: true }).click()

    // Возврат в библиотеку, курс пропал
    await expect(page).toHaveURL(/\/studio\/courses$/, { timeout: 10_000 })
    await expect(page.getByText(uniqueTitle)).toHaveCount(0)
  })
})
