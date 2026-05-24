import { test, expect, type Page } from '@playwright/test'
import { gotoHydrated } from './helpers'

// ---------------------------------------------------------------------------
// Структура, которую возвращает setupGatingFixture
// ---------------------------------------------------------------------------
interface GatingFixture {
  courseId: string
  lesson1Id: string
  lesson1Title: string
  lesson2Id: string
  lesson2Title: string
  testTitle: string
  authorSlug: string
  courseSlug: string
}

/**
 * Устанавливает authorSlug в user_profiles через Supabase REST API.
 * Если slug уже задан — оставляет как есть. Возвращает итоговый authorSlug.
 */
async function ensureAuthorSlug(page: Page, desiredSlug: string): Promise<string> {
  const supabaseUrl = process.env.SUPABASE_URL
  const supabaseKey = process.env.SUPABASE_KEY
  if (!supabaseUrl) throw new Error('SUPABASE_URL не задан в .env')
  if (!supabaseKey) throw new Error('SUPABASE_KEY не задан в .env')

  const cookies = await page.context().cookies()
  const authCookie = cookies.find(
    (c) => c.name.startsWith('sb-') && c.name.endsWith('-auth-token'),
  )
  if (!authCookie) {
    throw new Error('ensureAuthorSlug: cookie sb-*-auth-token не найдена')
  }

  let rawValue = authCookie.value
  if (rawValue.startsWith('base64-')) {
    rawValue = rawValue.slice(7)
  }
  const padded = rawValue + '='.repeat((4 - (rawValue.length % 4)) % 4)
  const decoded = Buffer.from(padded, 'base64').toString('utf-8')
  const session = JSON.parse(decoded) as { access_token: string; user: { id: string } }
  const accessToken = session.access_token
  const userId = session.user.id

  const getRes = await fetch(
    `${supabaseUrl}/rest/v1/user_profiles?select=slug&user_id=eq.${userId}`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        apikey: supabaseKey,
        'Content-Type': 'application/json',
      },
    },
  )
  if (!getRes.ok) {
    throw new Error(`ensureAuthorSlug: GET user_profiles failed ${getRes.status}`)
  }
  const profiles: Array<{ slug: string | null }> = await getRes.json()
  const existingSlug = profiles[0]?.slug ?? null
  if (existingSlug) return existingSlug

  const patchRes = await fetch(
    `${supabaseUrl}/rest/v1/user_profiles?user_id=eq.${userId}`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        apikey: supabaseKey,
        'Content-Type': 'application/json',
        Prefer: 'return=representation',
      },
      body: JSON.stringify({ slug: desiredSlug }),
    },
  )
  if (!patchRes.ok) {
    const body = await patchRes.text()
    throw new Error(`ensureAuthorSlug: PATCH user_profiles failed ${patchRes.status}: ${body}`)
  }
  return desiredSlug
}

/**
 * Вставляет test_block в редактор урока через slash-меню.
 * Предполагает, что страница уже открыта на /studio/courses/.../lessons/.../edit.
 * Кликает в нижнюю часть редактора чтобы курсор попал в editable-параграф.
 */
async function insertTestBlockViaSlash(page: Page, testTitle: string): Promise<void> {
  const editor = page.locator('.ProseMirror')
  await expect(editor).toBeVisible({ timeout: 8_000 })

  // Кликаем в нижнюю часть редактора — там всегда есть trailing empty paragraph
  const editorBox = await editor.boundingBox()
  if (editorBox) {
    await page.mouse.click(editorBox.x + editorBox.width / 2, editorBox.y + editorBox.height - 10)
  } else {
    await editor.click()
  }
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
  await expect(page.locator('[data-type="test-block"]').last()).toBeVisible({ timeout: 8_000 })
  // Ждём автосохранения
  await page.waitForTimeout(2000)
}

/**
 * Создаёт полную тестовую фикстуру для gating-спек:
 * - 1 курс → 1 модуль → 2 урока
 * - 1 тест с 1 вопросом (single_choice)
 * - тест вставлен в урок 1 ДВАЖДЫ (два test_block: первый будет gated)
 * - на ПЕРВОМ test_block включён gate=true
 * - оба урока опубликованы, курс опубликован
 * Возвращает { courseId, lesson1Id, lesson1Title, lesson2Id, lesson2Title, testTitle, authorSlug, courseSlug }.
 */
async function setupGatingFixture(page: Page): Promise<GatingFixture> {
  const ts = Date.now()
  const courseTitle = `Gating E2E ${ts}`

  // ---- 1. Создаём курс ----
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

  // Читаем courseSlug из поля формы
  const courseSlugInput = page.locator('#course-slug')
  await expect(courseSlugInput).toBeVisible({ timeout: 5_000 })
  const courseSlug = await courseSlugInput.inputValue()
  if (!courseSlug) throw new Error('courseSlug пустой на странице редактирования курса')

  // ---- 2. Создаём модуль ----
  const sectionTitle = `Модуль Gating ${ts}`
  const sectionInput = page.getByPlaceholder('Название нового модуля')
  await expect(sectionInput).toBeVisible()
  await sectionInput.fill(sectionTitle)
  await sectionInput.press('Enter')
  await expect(page.getByText(sectionTitle).first()).toBeVisible({ timeout: 8_000 })

  // ---- 3. Создаём урок 1 ----
  const lesson1Title = `Урок 1 Gating ${ts}`
  const lessonInput = page.getByPlaceholder('Название нового урока').first()
  await expect(lessonInput).toBeVisible()
  await lessonInput.fill(lesson1Title)
  await lessonInput.press('Enter')
  await expect(page.getByText(lesson1Title).first()).toBeVisible({ timeout: 8_000 })

  // Получаем lesson1Id через клик
  await page.getByText(lesson1Title).first().click()
  await expect(page).toHaveURL(/\/studio\/courses\/[0-9a-f-]+\/lessons\/[0-9a-f-]+\/edit/, {
    timeout: 10_000,
  })
  await page.waitForLoadState('networkidle')

  const lesson1Url = page.url()
  const lesson1Match = lesson1Url.match(/\/lessons\/([0-9a-f-]+)\/edit/)
  if (!lesson1Match) throw new Error(`Не удалось получить lesson1Id из URL: ${lesson1Url}`)
  const lesson1Id = lesson1Match[1]

  // Публикуем урок 1
  const publishSwitch1 = page.locator('#publish-toggle')
  await expect(publishSwitch1).toBeVisible({ timeout: 5_000 })
  const isChecked1 = await publishSwitch1.isChecked()
  if (!isChecked1) {
    await publishSwitch1.click()
    await page.waitForTimeout(1_000)
  }

  // ---- 4. Создаём тест с 1 вопросом ----
  const testTitle = `E2E Gating Тест ${ts}`
  await gotoHydrated(page, '/studio/tests/new')
  await page.locator('#test-title').fill(testTitle)
  await page.getByRole('button', { name: 'Создать тест' }).click()
  await expect(page).toHaveURL(/\/studio\/tests\/[0-9a-f-]+/, { timeout: 10_000 })
  await page.waitForLoadState('networkidle')

  // Добавляем вопрос типа «Один правильный»
  await page.getByRole('button', { name: '+ Добавить вопрос' }).click()
  await page.getByRole('menuitem', { name: 'Один правильный' }).click()
  const qDialog = page.getByRole('dialog')
  await expect(qDialog).toBeVisible({ timeout: 10_000 })

  await qDialog
    .locator('textarea[placeholder*="Введите текст вопроса"]')
    .fill('Вопрос для gating теста')
  await qDialog.locator('input[placeholder="Вариант 1"]').fill('Вариант A')
  await qDialog.locator('input[placeholder="Вариант 2"]').fill('Вариант B')
  await qDialog.getByRole('button', { name: 'Сохранить' }).click()
  await expect(qDialog).toBeHidden({ timeout: 10_000 })

  // ---- 5. Вставляем test_block ДВАЖДЫ в урок 1 ----
  await gotoHydrated(page, `/studio/courses/${courseId}/lessons/${lesson1Id}/edit`)
  await page.waitForLoadState('networkidle')

  // Первый test_block
  await insertTestBlockViaSlash(page, testTitle)

  // Второй test_block — insertTestBlockViaSlash кликает в нижнюю часть редактора,
  // попадая в trailing empty paragraph ниже первого блока
  await insertTestBlockViaSlash(page, testTitle)

  // Убеждаемся что два блока в редакторе
  await expect(page.locator('[data-type="test-block"]')).toHaveCount(2, { timeout: 8_000 })

  // ---- 6. Включаем gate=true на ПЕРВОМ test_block ----
  const firstTestBlock = page.locator('[data-type="test-block"]').first()
  const firstGateSwitch = firstTestBlock.locator('[role="switch"]')
  await expect(firstGateSwitch).toBeVisible({ timeout: 5_000 })
  const gateState = await firstGateSwitch.getAttribute('data-state')
  if (gateState !== 'checked') {
    await firstGateSwitch.click()
    await expect(firstGateSwitch).toHaveAttribute('data-state', 'checked', { timeout: 3_000 })
  }

  // Ждём автосохранения
  await page.waitForTimeout(2500)

  // ---- 7. Возвращаемся к курсу и создаём урок 2 ----
  await gotoHydrated(page, `/studio/courses/${courseId}`)
  await page.waitForLoadState('networkidle')

  const lesson2Title = `Урок 2 Gating ${ts}`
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

  // Публикуем урок 2
  const publishSwitch2 = page.locator('#publish-toggle')
  await expect(publishSwitch2).toBeVisible({ timeout: 5_000 })
  const isChecked2 = await publishSwitch2.isChecked()
  if (!isChecked2) {
    await publishSwitch2.click()
    await page.waitForTimeout(1_000)
  }

  // ---- 8. Задаём authorSlug ----
  await gotoHydrated(page, `/studio/courses/${courseId}`)
  await page.waitForLoadState('networkidle')

  const authorSlug = await ensureAuthorSlug(page, `e2e-gating-${ts}`)

  // ---- 9. Публикуем курс ----
  await page.reload()
  await page.waitForLoadState('networkidle')

  const publishBtn = page.getByRole('button', { name: 'Опубликовать' })
  if (await publishBtn.isVisible({ timeout: 3_000 }).catch(() => false)) {
    await publishBtn.click()
    await expect(
      page.getByText('Курс опубликован').or(page.locator('text=Снять с публикации')).first(),
    ).toBeVisible({ timeout: 10_000 })
  }

  return { courseId, lesson1Id, lesson1Title, lesson2Id, lesson2Title, testTitle, authorSlug, courseSlug }
}

/**
 * Записывается на курс (или продолжает, если уже записан) и ждёт перехода на урок.
 */
async function enrollAndGoToLesson(page: Page, courseId: string, lesson1Id: string, authorSlug: string, courseSlug: string): Promise<void> {
  const landingUrl = `/courses/${authorSlug}/${courseSlug}`

  await gotoHydrated(page, landingUrl)
  await page.waitForLoadState('networkidle')

  const continueBtn = page.getByRole('button', { name: 'Продолжить' })
  const enrollBtn = page.getByRole('button', { name: 'Записаться' })
  const alreadyEnrolled = await continueBtn.isVisible({ timeout: 3_000 }).catch(() => false)
  if (alreadyEnrolled) {
    await continueBtn.click()
  } else {
    await expect(enrollBtn).toBeVisible({ timeout: 8_000 })
    await enrollBtn.click()
  }

  await expect(page).toHaveURL(new RegExp(`/learn/${courseId}/${lesson1Id}`), {
    timeout: 20_000,
  })
  await page.waitForLoadState('networkidle')
}

// ===========================================================================
// Specs
// ===========================================================================

test.describe('Gating: gate + progress + course completion', () => {
  test.setTimeout(240_000)

  // -------------------------------------------------------------------------
  // Spec 1 — gated content hidden until passed
  // -------------------------------------------------------------------------
  test('Spec 1: скрытый контент до сдачи gate-теста', async ({ page }) => {
    const { courseId, lesson1Id, authorSlug, courseSlug } = await setupGatingFixture(page)

    await enrollAndGoToLesson(page, courseId, lesson1Id, authorSlug, courseSlug)

    // Первый test_block виден
    const testBlocks = page.locator('[data-type="test-block"]')
    await expect(testBlocks.first()).toBeVisible({ timeout: 8_000 })

    // Placeholder с текстом «🔒 Завершите тест выше...» виден
    await expect(
      page.locator('.tiptap-gate-placeholder'),
    ).toBeVisible({ timeout: 8_000 })
    await expect(
      page.locator('.tiptap-gate-placeholder'),
    ).toContainText('Завершите тест выше, чтобы открыть остальной контент урока')

    // Второй test_block скрыт (имеет класс tiptap-gated-hidden)
    const secondTestBlock = testBlocks.nth(1)
    // Блок имеет CSS display:none через tiptap-gated-hidden
    await expect(secondTestBlock).toBeHidden({ timeout: 5_000 })
  })

  // -------------------------------------------------------------------------
  // Spec 2 — gate raises content after submit
  // -------------------------------------------------------------------------
  test('Spec 2: контент открывается после сдачи gate-теста', async ({ page }) => {
    const { courseId, lesson1Id, authorSlug, courseSlug } = await setupGatingFixture(page)

    await enrollAndGoToLesson(page, courseId, lesson1Id, authorSlug, courseSlug)

    // Убеждаемся что placeholder виден (gate активен)
    await expect(page.locator('.tiptap-gate-placeholder')).toBeVisible({ timeout: 8_000 })

    // Запускаем первый (gated) тест
    const firstTestBlock = page.locator('[data-type="test-block"]').first()
    await expect(firstTestBlock.getByRole('button', { name: 'Начать тест' })).toBeVisible({ timeout: 8_000 })
    await firstTestBlock.getByRole('button', { name: 'Начать тест' }).click()

    // Ждём загрузки вопроса
    await expect(page.getByText(/Вопрос \d+ из \d+/)).toBeVisible({ timeout: 10_000 })

    // Отвечаем на вопрос
    const firstRadio = page.locator('[role="radio"]').first()
    const firstCheckbox = page.locator('[role="checkbox"]').first()
    const radioCount = await firstRadio.count()
    if (radioCount > 0) {
      await firstRadio.click()
    } else {
      await firstCheckbox.click()
    }

    // Завершаем тест
    await page.getByRole('button', { name: 'Завершить тест' }).click()

    // Ждём результата inline
    await expect(page.getByText(/%/).first()).toBeVisible({ timeout: 10_000 })

    // Placeholder исчезает
    await expect(page.locator('.tiptap-gate-placeholder')).not.toBeAttached({ timeout: 10_000 })

    // Второй test_block становится видимым
    await expect(page.locator('[data-type="test-block"]').nth(1)).toBeVisible({ timeout: 10_000 })
  })

  // -------------------------------------------------------------------------
  // Spec 3 — auto-complete lesson with gates
  // -------------------------------------------------------------------------
  test('Spec 3: урок с gate автозавершается после сдачи', async ({ page }) => {
    const { courseId, lesson1Id, lesson2Title, authorSlug, courseSlug } = await setupGatingFixture(page)

    await enrollAndGoToLesson(page, courseId, lesson1Id, authorSlug, courseSlug)

    // Сдаём gate-тест
    await expect(page.locator('.tiptap-gate-placeholder')).toBeVisible({ timeout: 8_000 })

    const firstTestBlock = page.locator('[data-type="test-block"]').first()
    await expect(firstTestBlock.getByRole('button', { name: 'Начать тест' })).toBeVisible({ timeout: 8_000 })
    await firstTestBlock.getByRole('button', { name: 'Начать тест' }).click()
    await expect(page.getByText(/Вопрос \d+ из \d+/)).toBeVisible({ timeout: 10_000 })

    const firstRadio = page.locator('[role="radio"]').first()
    const firstCheckbox = page.locator('[role="checkbox"]').first()
    if (await firstRadio.count() > 0) {
      await firstRadio.click()
    } else {
      await firstCheckbox.click()
    }

    await page.getByRole('button', { name: 'Завершить тест' }).click()
    await expect(page.getByText(/%/).first()).toBeVisible({ timeout: 10_000 })

    // Ждём автозавершения урока (watch gateState → complete)
    await page.waitForTimeout(1500)

    // Sidebar показывает CheckCircle на lesson 1
    const sidebar = page.locator('aside')
    // CheckCircle рендерится SVG с классом text-green-500 рядом со ссылкой на lesson 1
    const lesson1Link = sidebar.getByRole('link').filter({ hasText: /Урок 1 Gating/ })
    await expect(lesson1Link.locator('svg.text-green-500')).toBeVisible({ timeout: 10_000 })

    // Кнопка «Завершить урок» НЕ показана (gateState.hasGates = true + allPassed = true)
    // По коду страницы: кнопка видна только при !gateState.hasGates, иначе скрыта
    const completeBtn = page.getByRole('button', { name: 'Завершить урок' })
    // Кнопка может быть disabled (если урок already completed) или вовсе не в DOM
    const isCompleteBtnVisible = await completeBtn.isVisible({ timeout: 3_000 }).catch(() => false)
    if (isCompleteBtnVisible) {
      // Если кнопка видна — она должна быть disabled (урок уже завершён)
      await expect(completeBtn).toBeDisabled()
    }
    // Иначе — кнопки нет в DOM вовсе, что тоже корректно

    // Badge «Урок завершён» видна (отображается когда lesson completed)
    await expect(
      page.locator('[data-slot="badge"]').filter({ hasText: 'Урок завершён' }),
    ).toBeVisible({ timeout: 8_000 })

    // Lesson 2 в сайдбаре по-прежнему не завершён (нет CheckCircle)
    const lesson2Link = sidebar.getByRole('link').filter({ hasText: /Урок 2 Gating/ })
    await expect(lesson2Link).toBeVisible({ timeout: 5_000 })
    await expect(lesson2Link.locator('svg.text-green-500')).not.toBeAttached({ timeout: 3_000 })
  })

  // -------------------------------------------------------------------------
  // Spec 4 — lesson without gates uses manual button (regression Phase 6b)
  // -------------------------------------------------------------------------
  test('Spec 4: урок без gate — кнопка «Завершить урок» доступна', async ({ page }) => {
    const { courseId, lesson1Id, lesson2Id, lesson2Title, authorSlug, courseSlug } = await setupGatingFixture(page)

    // Сначала записываемся (enrollAndGoToLesson на lesson 1, чтобы enrollment создался)
    await enrollAndGoToLesson(page, courseId, lesson1Id, authorSlug, courseSlug)

    // Переходим напрямую к уроку 2 (без gates)
    await gotoHydrated(page, `/learn/${courseId}/${lesson2Id}`)
    await page.waitForLoadState('networkidle')

    // Заголовок урока 2 виден
    await expect(page.locator('h1').filter({ hasText: lesson2Title })).toBeVisible({ timeout: 8_000 })

    // Кнопка «Завершить урок» видна и включена (нет gates → отображается)
    const completeBtn = page.getByRole('button', { name: 'Завершить урок' })

    // Если урок уже завершён из предыдущего прогона — badge видна
    const alreadyCompleted = await page
      .locator('[data-slot="badge"]')
      .filter({ hasText: 'Урок завершён' })
      .isVisible({ timeout: 3_000 })
      .catch(() => false)

    if (!alreadyCompleted) {
      await expect(completeBtn).toBeVisible({ timeout: 8_000 })
      await expect(completeBtn).toBeEnabled()

      // Нажимаем
      await completeBtn.click()

      // Тост «Урок завершён»
      await expect(page.getByText('Урок завершён').first()).toBeVisible({ timeout: 8_000 })

      // CheckCircle появляется в sidebar для lesson 2
      const sidebar = page.locator('aside')
      const lesson2Link = sidebar.getByRole('link').filter({ hasText: /Урок 2 Gating/ })
      await expect(lesson2Link.locator('svg.text-green-500')).toBeVisible({ timeout: 10_000 })
    } else {
      // Урок уже завершён — просто проверяем что badge видна
      await expect(
        page.locator('[data-slot="badge"]').filter({ hasText: 'Урок завершён' }),
      ).toBeVisible({ timeout: 5_000 })
    }
  })

  // -------------------------------------------------------------------------
  // Spec 5 — in_progress sidebar icon
  // -------------------------------------------------------------------------
  test('Spec 5: sidebar показывает Circle (in_progress) при открытии урока', async ({ page }) => {
    const { courseId, lesson1Id, lesson2Id, lesson2Title, authorSlug, courseSlug } = await setupGatingFixture(page)

    // Записываемся и открываем lesson 1 (чтобы enrollment существовал)
    await enrollAndGoToLesson(page, courseId, lesson1Id, authorSlug, courseSlug)

    // Переходим к уроку 2 — он fresh, не начат
    await gotoHydrated(page, `/learn/${courseId}/${lesson2Id}`)
    await page.waitForLoadState('networkidle')

    await expect(page.locator('h1').filter({ hasText: lesson2Title })).toBeVisible({ timeout: 8_000 })

    // Урок 2 должен стать in_progress (startLessonAndFetchPassed на mount)
    // Sidebar показывает Circle (blue) или CheckCircle (если уже завершён)
    const sidebar = page.locator('aside')
    const lesson2Link = sidebar.getByRole('link').filter({ hasText: /Урок 2 Gating/ })
    await expect(lesson2Link).toBeVisible({ timeout: 5_000 })

    // Ждём upsert in_progress
    await page.waitForTimeout(1500)

    // Либо in_progress (Circle синий) либо completed (CheckCircle зелёный)
    const greenCheck = lesson2Link.locator('svg.text-green-500')
    const blueCircle = lesson2Link.locator('svg.text-blue-500')

    const isCompleted = await greenCheck.isVisible({ timeout: 2_000 }).catch(() => false)
    const isInProgress = await blueCircle.isVisible({ timeout: 2_000 }).catch(() => false)

    // Один из двух иконок должен быть виден (в зависимости от состояния)
    expect(isCompleted || isInProgress).toBe(true)

    // Если урок не был завершён ранее — должен быть in_progress
    if (!isCompleted) {
      await expect(blueCircle).toBeVisible({ timeout: 5_000 })
    }
  })

  // -------------------------------------------------------------------------
  // Spec 6 — course completion
  // -------------------------------------------------------------------------
  test('Spec 6: завершение курса — тост «Курс пройден! 🎉»', async ({ page }) => {
    const { courseId, lesson1Id, lesson2Id, authorSlug, courseSlug } = await setupGatingFixture(page)

    // ---- Шаг 1: Завершаем lesson 1 через gate-тест ----
    await enrollAndGoToLesson(page, courseId, lesson1Id, authorSlug, courseSlug)

    await expect(page.locator('.tiptap-gate-placeholder')).toBeVisible({ timeout: 8_000 })

    const firstTestBlock = page.locator('[data-type="test-block"]').first()
    await expect(firstTestBlock.getByRole('button', { name: 'Начать тест' })).toBeVisible({ timeout: 8_000 })
    await firstTestBlock.getByRole('button', { name: 'Начать тест' }).click()
    await expect(page.getByText(/Вопрос \d+ из \d+/)).toBeVisible({ timeout: 10_000 })

    const firstRadio = page.locator('[role="radio"]').first()
    if (await firstRadio.count() > 0) {
      await firstRadio.click()
    } else {
      await page.locator('[role="checkbox"]').first().click()
    }

    await page.getByRole('button', { name: 'Завершить тест' }).click()
    await expect(page.getByText(/%/).first()).toBeVisible({ timeout: 10_000 })

    // Ждём автозавершения lesson 1
    await page.waitForTimeout(1500)

    // ---- Шаг 2: Завершаем lesson 2 вручную ----
    await gotoHydrated(page, `/learn/${courseId}/${lesson2Id}`)
    await page.waitForLoadState('networkidle')

    const completeBtn = page.getByRole('button', { name: 'Завершить урок' })
    const alreadyCompleted = await page
      .locator('[data-slot="badge"]')
      .filter({ hasText: 'Урок завершён' })
      .isVisible({ timeout: 3_000 })
      .catch(() => false)

    if (!alreadyCompleted) {
      await expect(completeBtn).toBeVisible({ timeout: 8_000 })
      await expect(completeBtn).toBeEnabled()
      await completeBtn.click()

      // Тост «Курс пройден! 🎉» — оба урока завершены
      await expect(page.getByText('Курс пройден! 🎉').first()).toBeVisible({ timeout: 15_000 })
    } else {
      // Оба урока уже завершены (предыдущий прогон) — enrollment должен быть completed
      // Просто проверяем что badge lesson 2 видна
      await expect(
        page.locator('[data-slot="badge"]').filter({ hasText: 'Урок завершён' }),
      ).toBeVisible({ timeout: 5_000 })
    }
  })
})
