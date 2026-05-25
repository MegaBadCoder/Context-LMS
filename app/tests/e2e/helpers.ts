import type { Page } from '@playwright/test'

/**
 * Переходит на страницу и ждёт, пока Nuxt отгидрирует Vue.
 *
 * Без этого ожидания `page.locator(...).fill(value)` ставит значение в DOM
 * раньше, чем v-model подключится. Тогда Vue затирает поле пустым `ref`,
 * а клик по `type="submit"` уходит нативным GET (видно по `?` в URL).
 */
export async function gotoHydrated(page: Page, url: string): Promise<void> {
  await page.goto(url)
  await page.waitForLoadState('networkidle')
}
