import { test as setup, expect } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const STORAGE_STATE = resolve(__dirname, '..', '.auth', 'user.json')

const EMAIL = process.env.E2E_EMAIL
const PASSWORD = process.env.E2E_PASSWORD

setup('authenticate', async ({ page }) => {
  if (!EMAIL || !PASSWORD) {
    throw new Error(
      'E2E_EMAIL и E2E_PASSWORD должны быть в app/.env. ' +
        'Тестового юзера e2e@test.local уже создал в Supabase ' +
        '(пароль e2e-secret-pass-2026).',
    )
  }
  await mkdir(dirname(STORAGE_STATE), { recursive: true })

  await page.goto('/sign-in')
  // Ждём, пока Nuxt отгидрирует страницу: иначе fill() ставит значение в DOM
  // раньше, чем v-model подключается, и Vue затирает поля пустыми ref'ами.
  await page.waitForLoadState('networkidle')
  await page.locator('#email').fill(EMAIL)
  await page.locator('#password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Войти' }).click()

  // Успешный вход → редирект на /profile.
  await expect(page).toHaveURL(/\/profile/, { timeout: 10_000 })
  await page.context().storageState({ path: STORAGE_STATE })
})
