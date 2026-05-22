import { test, expect, type Page, type BrowserContext } from '@playwright/test'
import { gotoHydrated } from './helpers'

/**
 * Полная установка для превью-спек:
 * - 1 курс → 1 модуль → 2 урока
 * - 1 тест с 1 вопросом (single_choice) в студии тестов
 * - тест вставлен в урок 1 через slash-меню
 * Возвращает { courseId, lesson1Id, lesson1Title, lesson2Id, lesson2Title, testTitle }
 */
async function setupPreviewFixture(page: Page): Promise<{
  courseId: string
  lesson1Id: string
  lesson1Title: string
  lesson2Id: string
  lesson2Title: string
  testTitle: string
}> {
  const ts = Date.now()

  // 1. Создаём курс
  await gotoHydrated(page, '/studio/courses')
  await page.getByRole('button', { name: /Новый курс/ }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await dialog.locator('input').first().fill(`Preview E2E ${ts}`)
  await dialog.getByRole('button', { name: /Создать/ }).click()
  await expect(page).toHaveURL(/\/studio\/courses\/[0-9a-f-]+/, { timeout: 10_000 })
  await page.waitForLoadState('networkidle')

  const courseUrl = page.url()
  const courseMatch = courseUrl.match(/\/studio\/courses\/([0-9a-f-]+)/)
  if (!courseMatch) throw new Error(`Не удалось получить courseId из URL: ${courseUrl}`)
  const courseId = courseMatch[1]

  // 2. Создаём модуль
  const sectionTitle = `Модуль Preview ${ts}`
  const sectionInput = page.getByPlaceholder('Название нового модуля')
  await expect(sectionInput).toBeVisible()
  await sectionInput.fill(sectionTitle)
  await sectionInput.press('Enter')
  await expect(page.getByText(sectionTitle).first()).toBeVisible({ timeout: 8_000 })

  // 3. Создаём урок 1
  const lesson1Title = `Урок 1 Preview ${ts}`
  const lessonInput = page.getByPlaceholder('Название нового урока').first()
  await expect(lessonInput).toBeVisible()
  await lessonInput.fill(lesson1Title)
  await lessonInput.press('Enter')
  await expect(page.getByText(lesson1Title).first()).toBeVisible({ timeout: 8_000 })

  // 4. Открываем урок 1 чтобы получить его ID
  await page.getByText(lesson1Title).first().click()
  await expect(page).toHaveURL(/\/studio\/courses\/[0-9a-f-]+\/lessons\/[0-9a-f-]+\/edit/, {
    timeout: 10_000,
  })
  await page.waitForLoadState('networkidle')

  const lesson1Url = page.url()
  const lesson1Match = lesson1Url.match(/\/lessons\/([0-9a-f-]+)\/edit/)
  if (!lesson1Match) throw new Error(`Не удалось получить lesson1Id из URL: ${lesson1Url}`)
  const lesson1Id = lesson1Match[1]

  // 5. Возвращаемся на страницу курса и добавляем урок 2
  await gotoHydrated(page, `/studio/courses/${courseId}`)
  await page.waitForLoadState('networkidle')

  const lesson2Title = `Урок 2 Preview ${ts}`
  const lessonInput2 = page.getByPlaceholder('Название нового урока').first()
  await expect(lessonInput2).toBeVisible()
  await lessonInput2.fill(lesson2Title)
  await lessonInput2.press('Enter')
  await expect(page.getByText(lesson2Title).first()).toBeVisible({ timeout: 8_000 })

  // Получаем lesson2Id через клик
  await page.getByText(lesson2Title).first().click()
  await expect(page).toHaveURL(/\/studio\/courses\/[0-9a-f-]+\/lessons\/[0-9a-f-]+\/edit/, {
    timeout: 10_000,
  })
  await page.waitForLoadState('networkidle')

  const lesson2Url = page.url()
  const lesson2Match = lesson2Url.match(/\/lessons\/([0-9a-f-]+)\/edit/)
  if (!lesson2Match) throw new Error(`Не удалось получить lesson2Id из URL: ${lesson2Url}`)
  const lesson2Id = lesson2Match[1]

  // 6. Создаём тест с 1 вопросом в студии тестов
  const testTitle = `E2E Preview Тест ${ts}`
  await gotoHydrated(page, '/studio/tests/new')
  await page.locator('#test-title').fill(testTitle)
  await page.getByRole('button', { name: 'Создать тест' }).click()
  await expect(page).toHaveURL(/\/studio\/tests\/[0-9a-f-]+/, { timeout: 10_000 })
  await page.waitForLoadState('networkidle')

  // Добавляем вопрос типа «Один правильный»
  await page.getByRole('button', { name: '+ Добавить вопрос' }).click()
  await page.getByRole('menuitem', { name: 'Один правильный' }).click()
  const qDialog = page.getByRole('dialog')
  await expect(qDialog).toBeVisible({ timeout: 5_000 })

  // Заполняем текст вопроса
  await qDialog
    .locator('textarea[placeholder*="Введите текст вопроса"]')
    .fill('Вопрос для E2E preview теста')

  // Заполняем варианты (по умолчанию уже 2 пустых опции)
  await qDialog.locator('input[placeholder="Вариант 1"]').fill('Вариант A')
  await qDialog.locator('input[placeholder="Вариант 2"]').fill('Вариант B')

  // Первый radio уже отмечен как правильный по умолчанию — не трогаем

  await qDialog.getByRole('button', { name: 'Сохранить' }).click()
  await expect(qDialog).toBeHidden({ timeout: 10_000 })

  // 7. Идём в урок 1 и вставляем тест через slash-меню
  await gotoHydrated(page, `/studio/courses/${courseId}/lessons/${lesson1Id}/edit`)
  await page.waitForLoadState('networkidle')

  const editor = page.locator('.ProseMirror')
  await expect(editor).toBeVisible({ timeout: 8_000 })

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

  // Ждём автосохранения
  await page.waitForTimeout(2000)

  return { courseId, lesson1Id, lesson1Title, lesson2Id, lesson2Title, testTitle }
}

test.describe('Превью курса', () => {
  test.setTimeout(120_000)

  /**
   * Открывает превью курса в новой вкладке через кнопку «Просмотр»
   * на странице курса (as="a" target="_blank").
   * Возвращает новую страницу.
   */
  async function openPreviewPage(
    page: Page,
    context: BrowserContext,
    courseId: string,
  ): Promise<Page> {
    await gotoHydrated(page, `/studio/courses/${courseId}`)
    await page.waitForLoadState('networkidle')

    const [previewPage] = await Promise.all([
      context.waitForEvent('page'),
      page.getByRole('link', { name: /Просмотр/ }).click(),
    ])

    await previewPage.waitForLoadState('networkidle')
    return previewPage
  }

  test('Spec 1: превью открывается из редактора курса', async ({ page, context }) => {
    const { courseId, lesson1Id, lesson1Title, lesson2Title } =
      await setupPreviewFixture(page)

    const previewPage = await openPreviewPage(page, context, courseId)

    // URL должен перенаправить на первый урок
    await expect(previewPage).toHaveURL(
      new RegExp(`/studio/courses/${courseId}/preview/${lesson1Id}`),
      { timeout: 15_000 },
    )

    // Сайдбар содержит оба урока
    const sidebar = previewPage.locator('aside')
    await expect(sidebar.getByText(lesson1Title)).toBeVisible({ timeout: 8_000 })
    await expect(sidebar.getByText(lesson2Title)).toBeVisible({ timeout: 8_000 })

    // Основной контент: заголовок урока 1
    await expect(previewPage.locator('h1').filter({ hasText: lesson1Title })).toBeVisible({
      timeout: 8_000,
    })

    // test_block карточка видна (инвариант I6: режим просмотра без кнопок редактирования)
    await expect(previewPage.locator('[data-type="test-block"]')).toBeVisible({ timeout: 8_000 })

    await previewPage.close()
  })

  test('Spec 2: навигация между уроками через сайдбар', async ({ page, context }) => {
    const { courseId, lesson1Id, lesson2Id, lesson2Title } =
      await setupPreviewFixture(page)

    const previewPage = await openPreviewPage(page, context, courseId)

    // Ждём загрузки урока 1
    await expect(previewPage).toHaveURL(
      new RegExp(`/studio/courses/${courseId}/preview/${lesson1Id}`),
      { timeout: 15_000 },
    )

    // Кликаем на урок 2 в сайдбаре
    const sidebar = previewPage.locator('aside')
    await sidebar.getByText(lesson2Title).click()

    // URL обновился на lesson2
    await expect(previewPage).toHaveURL(
      new RegExp(`/studio/courses/${courseId}/preview/${lesson2Id}`),
      { timeout: 10_000 },
    )

    // h1 содержит название урока 2
    await expect(previewPage.locator('h1').filter({ hasText: lesson2Title })).toBeVisible({
      timeout: 8_000,
    })

    await previewPage.close()
  })

  test('Spec 3: начало теста inline', async ({ page, context }) => {
    const { courseId, lesson1Id } = await setupPreviewFixture(page)

    const previewPage = await openPreviewPage(page, context, courseId)

    await expect(previewPage).toHaveURL(
      new RegExp(`/studio/courses/${courseId}/preview/${lesson1Id}`),
      { timeout: 15_000 },
    )

    // Кнопка «Начать тест» видна
    const testBlock = previewPage.locator('[data-type="test-block"]')
    await expect(testBlock.getByRole('button', { name: 'Начать тест' })).toBeVisible({
      timeout: 8_000,
    })

    // Нажимаем «Начать тест»
    await testBlock.getByRole('button', { name: 'Начать тест' }).click()

    // Появляется счётчик «Вопрос N из M»
    await expect(previewPage.getByText(/Вопрос \d+ из \d+/)).toBeVisible({ timeout: 10_000 })

    // Кнопка «Начать тест» больше не видна
    await expect(testBlock.getByRole('button', { name: 'Начать тест' })).toBeHidden({
      timeout: 5_000,
    })

    await previewPage.close()
  })

  test('Spec 4: отправка теста — результат inline без навигации', async ({ page, context }) => {
    const { courseId, lesson1Id } = await setupPreviewFixture(page)

    const previewPage = await openPreviewPage(page, context, courseId)

    await expect(previewPage).toHaveURL(
      new RegExp(`/studio/courses/${courseId}/preview/${lesson1Id}`),
      { timeout: 15_000 },
    )

    const testBlock = previewPage.locator('[data-type="test-block"]')
    await expect(testBlock.getByRole('button', { name: 'Начать тест' })).toBeVisible({
      timeout: 8_000,
    })
    await testBlock.getByRole('button', { name: 'Начать тест' }).click()

    // Ждём загрузки вопроса
    await expect(previewPage.getByText(/Вопрос \d+ из \d+/)).toBeVisible({ timeout: 10_000 })

    // Кликаем на первый вариант ответа (radio или checkbox)
    const firstRadio = previewPage.locator('[role="radio"]').first()
    const firstCheckbox = previewPage.locator('[role="checkbox"]').first()

    const radioCount = await firstRadio.count()
    if (radioCount > 0) {
      await firstRadio.click()
    } else {
      await firstCheckbox.click()
    }

    // Нажимаем «Завершить тест» (последний вопрос → submit)
    await previewPage.getByRole('button', { name: 'Завершить тест' }).click()

    // URL не изменился
    await expect(previewPage).toHaveURL(
      new RegExp(`/studio/courses/${courseId}/preview/${lesson1Id}`),
      { timeout: 5_000 },
    )

    // Результат отображается inline: процент и бейдж
    await expect(previewPage.getByText(/%/).first()).toBeVisible({ timeout: 10_000 })
    await expect(
      previewPage.getByText('Сдано').or(previewPage.getByText('Не сдано')),
    ).toBeVisible({ timeout: 8_000 })

    // Кнопка повтора видна
    await expect(previewPage.getByRole('button', { name: 'Пройти ещё раз' })).toBeVisible({
      timeout: 5_000,
    })

    await previewPage.close()
  })

  test('Spec 5: повтор создаёт новую попытку', async ({ page, context }) => {
    const { courseId, lesson1Id } = await setupPreviewFixture(page)

    const previewPage = await openPreviewPage(page, context, courseId)

    await expect(previewPage).toHaveURL(
      new RegExp(`/studio/courses/${courseId}/preview/${lesson1Id}`),
      { timeout: 15_000 },
    )

    const testBlock = previewPage.locator('[data-type="test-block"]')
    await expect(testBlock.getByRole('button', { name: 'Начать тест' })).toBeVisible({
      timeout: 8_000,
    })
    await testBlock.getByRole('button', { name: 'Начать тест' }).click()

    await expect(previewPage.getByText(/Вопрос \d+ из \d+/)).toBeVisible({ timeout: 10_000 })

    // Отвечаем на вопрос
    const firstRadio = previewPage.locator('[role="radio"]').first()
    const firstCheckbox = previewPage.locator('[role="checkbox"]').first()
    const radioCount = await firstRadio.count()
    if (radioCount > 0) {
      await firstRadio.click()
    } else {
      await firstCheckbox.click()
    }

    await previewPage.getByRole('button', { name: 'Завершить тест' }).click()
    await expect(previewPage.getByRole('button', { name: 'Пройти ещё раз' })).toBeVisible({
      timeout: 10_000,
    })

    // Нажимаем «Пройти ещё раз»
    await previewPage.getByRole('button', { name: 'Пройти ещё раз' }).click()

    // URL не изменился
    await expect(previewPage).toHaveURL(
      new RegExp(`/studio/courses/${courseId}/preview/${lesson1Id}`),
      { timeout: 5_000 },
    )

    // Вернулись в состояние прохождения
    await expect(previewPage.getByText(/Вопрос \d+ из \d+/)).toBeVisible({ timeout: 10_000 })

    await previewPage.close()
  })
})
