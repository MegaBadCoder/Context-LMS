import { test, expect, type Page } from '@playwright/test'
import { gotoHydrated } from './helpers'

// ---------------------------------------------------------------------------
// Структура, которую возвращает setupStudentFixture
// ---------------------------------------------------------------------------
interface StudentFixture {
  courseId: string
  courseTitle: string
  lesson1Id: string
  lesson1Title: string
  lesson2Id: string
  lesson2Title: string
  testTitle: string
  authorSlug: string
  courseSlug: string
}

/**
 * Устанавливает authorSlug в user_profiles через Supabase REST API,
 * используя auth-токен из cookie браузерной страницы.
 * @nuxtjs/supabase хранит сессию в cookie `sb-<project-ref>-auth-token`
 * в виде base64-encoded JSON.
 * Если slug уже задан — оставляет как есть.
 * Возвращает итоговый authorSlug.
 */
async function ensureAuthorSlug(page: Page, desiredSlug: string): Promise<string> {
  const supabaseUrl = process.env.SUPABASE_URL
  const supabaseKey = process.env.SUPABASE_KEY
  if (!supabaseUrl) throw new Error('SUPABASE_URL не задан в .env')
  if (!supabaseKey) throw new Error('SUPABASE_KEY не задан в .env')

  // Извлекаем cookies из контекста страницы
  const cookies = await page.context().cookies()
  const authCookie = cookies.find(
    (c) => c.name.startsWith('sb-') && c.name.endsWith('-auth-token'),
  )
  if (!authCookie) {
    throw new Error('ensureAuthorSlug: cookie sb-*-auth-token не найдена')
  }

  // Cookie значение: "base64-<base64json>" или просто base64json
  let rawValue = authCookie.value
  if (rawValue.startsWith('base64-')) {
    rawValue = rawValue.slice(7)
  }
  // Добавляем padding для base64
  const padded = rawValue + '='.repeat((4 - (rawValue.length % 4)) % 4)
  const decoded = Buffer.from(padded, 'base64').toString('utf-8')
  const session = JSON.parse(decoded) as { access_token: string; user: { id: string } }
  const accessToken = session.access_token
  const userId = session.user.id

  // Проверяем/задаём slug через Supabase REST API с auth-токеном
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

  // Slug не задан — ставим desiredSlug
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
 * Создаёт полную тестовую фикстуру для студенческого флоу:
 * - 1 курс → 1 модуль → 2 урока → 1 тест в уроке 1
 * - оба урока публикуются
 * - курс публикуется (требует authorSlug в user_profiles)
 * Возвращает { courseId, lesson1Id, lesson2Id, testTitle, authorSlug, courseSlug }.
 */
async function setupStudentFixture(page: Page): Promise<StudentFixture> {
  const ts = Date.now()
  const courseTitle = `Student E2E ${ts}`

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
  const sectionTitle = `Модуль Student ${ts}`
  const sectionInput = page.getByPlaceholder('Название нового модуля')
  await expect(sectionInput).toBeVisible()
  await sectionInput.fill(sectionTitle)
  await sectionInput.press('Enter')
  await expect(page.getByText(sectionTitle).first()).toBeVisible({ timeout: 8_000 })

  // ---- 3. Создаём урок 1 ----
  const lesson1Title = `Урок 1 Student ${ts}`
  const lessonInput = page.getByPlaceholder('Название нового урока').first()
  await expect(lessonInput).toBeVisible()
  await lessonInput.fill(lesson1Title)
  await lessonInput.press('Enter')
  await expect(page.getByText(lesson1Title).first()).toBeVisible({ timeout: 8_000 })

  // ---- 4. Получаем lesson1Id через клик ----
  await page.getByText(lesson1Title).first().click()
  await expect(page).toHaveURL(/\/studio\/courses\/[0-9a-f-]+\/lessons\/[0-9a-f-]+\/edit/, {
    timeout: 10_000,
  })
  await page.waitForLoadState('networkidle')

  const lesson1Url = page.url()
  const lesson1Match = lesson1Url.match(/\/lessons\/([0-9a-f-]+)\/edit/)
  if (!lesson1Match) throw new Error(`Не удалось получить lesson1Id из URL: ${lesson1Url}`)
  const lesson1Id = lesson1Match[1]

  // Публикуем урок 1 через Switch
  const publishSwitch = page.locator('#publish-toggle')
  await expect(publishSwitch).toBeVisible({ timeout: 5_000 })
  const isChecked = await publishSwitch.isChecked()
  if (!isChecked) {
    await publishSwitch.click()
    // Ждём toast или изменения состояния
    await page.waitForTimeout(1_000)
  }

  // ---- 5. Возвращаемся к курсу и создаём урок 2 ----
  await gotoHydrated(page, `/studio/courses/${courseId}`)
  await page.waitForLoadState('networkidle')

  const lesson2Title = `Урок 2 Student ${ts}`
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

  // Публикуем урок 2 через Switch
  const publishSwitch2 = page.locator('#publish-toggle')
  await expect(publishSwitch2).toBeVisible({ timeout: 5_000 })
  const isChecked2 = await publishSwitch2.isChecked()
  if (!isChecked2) {
    await publishSwitch2.click()
    await page.waitForTimeout(1_000)
  }

  // ---- 6. Создаём тест с 1 вопросом в студии тестов ----
  const testTitle = `E2E Student Тест ${ts}`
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

  await qDialog
    .locator('textarea[placeholder*="Введите текст вопроса"]')
    .fill('Вопрос для E2E student теста')
  await qDialog.locator('input[placeholder="Вариант 1"]').fill('Вариант A')
  await qDialog.locator('input[placeholder="Вариант 2"]').fill('Вариант B')
  await qDialog.getByRole('button', { name: 'Сохранить' }).click()
  await expect(qDialog).toBeHidden({ timeout: 10_000 })

  // ---- 7. Вставляем тест в урок 1 через slash-меню ----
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

  // ---- 8. Задаём authorSlug в user_profiles если не задан ----
  // Переходим на страницу, где Supabase клиент инициализирован (любая auth-страница)
  await gotoHydrated(page, `/studio/courses/${courseId}`)
  await page.waitForLoadState('networkidle')

  const authorSlug = await ensureAuthorSlug(page, `e2e-author-${ts}`)

  // ---- 9. Публикуем курс через UI ----
  // После ensureAuthorSlug мы уже на странице курса; гарантируем корректную загрузку
  await page.reload()
  await page.waitForLoadState('networkidle')

  // Кнопка «Опубликовать» — публикуем только если ещё не опубликован
  const publishBtn = page.getByRole('button', { name: 'Опубликовать' })
  if (await publishBtn.isVisible({ timeout: 3_000 }).catch(() => false)) {
    await publishBtn.click()
    // Ждём смены badge или toast
    await expect(
      page.getByText('Курс опубликован').or(page.locator('text=Снять с публикации')).first(),
    ).toBeVisible({ timeout: 10_000 })
  }

  return { courseId, courseTitle, lesson1Id, lesson1Title, lesson2Id, lesson2Title, testTitle, authorSlug, courseSlug }
}

// ---------------------------------------------------------------------------
// Вспомогательная функция: URL лендинга курса
// ---------------------------------------------------------------------------
function courseLandingUrl(authorSlug: string, courseSlug: string) {
  return `/courses/${authorSlug}/${courseSlug}`
}

// ===========================================================================
// Specs
// ===========================================================================

test.describe('Студенческий флоу курса', () => {
  test.setTimeout(180_000)

  // -------------------------------------------------------------------------
  // Spec 1: анон видит лендинг, редиректится на /sign-in по клику «Записаться»
  // -------------------------------------------------------------------------
  test('Spec 1: анон видит лендинг, редиректится на sign-in', async ({ page, browser }) => {
    const { authorSlug, courseSlug } = await setupStudentFixture(page)
    const landingUrl = courseLandingUrl(authorSlug, courseSlug)

    // Создаём анонимный контекст (без auth storage)
    const anonContext = await browser.newContext({ storageState: { cookies: [], origins: [] } })
    const anonPage = await anonContext.newPage()

    try {
      await anonPage.goto(landingUrl)
      await anonPage.waitForLoadState('networkidle')

      // Лендинг доступен — заголовок курса виден (SSR-страница)
      await expect(anonPage.locator('h1').first()).toBeVisible({ timeout: 10_000 })

      // Страница не 404
      const body = anonPage.locator('body')
      await expect(body).not.toContainText('404')

      // Кнопка «Записаться» видна (анонимный пользователь не enrolled)
      const enrollBtn = anonPage.getByRole('button', { name: 'Записаться' })
      await expect(enrollBtn).toBeVisible({ timeout: 8_000 })

      // Клик → редирект на /sign-in?next=...
      await enrollBtn.click()
      await expect(anonPage).toHaveURL(/\/sign-in/, { timeout: 10_000 })
    } finally {
      await anonContext.close()
    }
  })

  // -------------------------------------------------------------------------
  // Spec 2: авторизованный пользователь записывается и попадает на первый урок
  // -------------------------------------------------------------------------
  test('Spec 2: запись на курс → попадаем на первый урок', async ({ page }) => {
    const { courseId, lesson1Id, authorSlug, courseSlug } = await setupStudentFixture(page)
    const landingUrl = courseLandingUrl(authorSlug, courseSlug)

    await gotoHydrated(page, landingUrl)
    await page.waitForLoadState('networkidle')

    // Кнопка «Записаться» или «Продолжить» (если уже enrolled из предыдущего прогона)
    const continueBtn = page.getByRole('button', { name: 'Продолжить' })
    const enrollBtn = page.getByRole('button', { name: 'Записаться' })

    const alreadyEnrolled = await continueBtn.isVisible({ timeout: 3_000 }).catch(() => false)
    if (alreadyEnrolled) {
      await continueBtn.click()
    } else {
      await expect(enrollBtn).toBeVisible({ timeout: 8_000 })
      await enrollBtn.click()
    }

    // После записи → /learn/<courseId> → resolver редиректит на первый опубликованный урок
    await expect(page).toHaveURL(new RegExp(`/learn/${courseId}/${lesson1Id}`), { timeout: 20_000 })
  })

  // -------------------------------------------------------------------------
  // Spec 3: страница урока показывает сайдбар + контент
  // -------------------------------------------------------------------------
  test('Spec 3: страница урока: сайдбар + заголовок', async ({ page }) => {
    const { courseId, lesson1Id, lesson1Title, lesson2Title, authorSlug, courseSlug } =
      await setupStudentFixture(page)
    const landingUrl = courseLandingUrl(authorSlug, courseSlug)

    // Записываемся (или используем существующую запись)
    await gotoHydrated(page, landingUrl)
    await page.waitForLoadState('networkidle')

    const continueBtn = page.getByRole('button', { name: 'Продолжить' })
    const enrollBtn = page.getByRole('button', { name: 'Записаться' })
    const alreadyEnrolled = await continueBtn.isVisible({ timeout: 3_000 }).catch(() => false)
    if (alreadyEnrolled) {
      await continueBtn.click()
    } else {
      await enrollBtn.click()
    }

    // Ждём урок 1
    await expect(page).toHaveURL(new RegExp(`/learn/${courseId}/${lesson1Id}`), {
      timeout: 20_000,
    })
    await page.waitForLoadState('networkidle')

    // Сайдбар содержит оба урока
    const sidebar = page.locator('aside')
    await expect(sidebar.getByText(lesson1Title)).toBeVisible({ timeout: 8_000 })
    await expect(sidebar.getByText(lesson2Title)).toBeVisible({ timeout: 8_000 })

    // Основной контент: заголовок урока 1
    await expect(page.locator('h1').filter({ hasText: lesson1Title })).toBeVisible({
      timeout: 8_000,
    })
  })

  // -------------------------------------------------------------------------
  // Spec 4: прохождение теста в real-режиме
  // -------------------------------------------------------------------------
  test('Spec 4: тест в real-режиме — результат inline', async ({ page }) => {
    const { courseId, lesson1Id, authorSlug, courseSlug } = await setupStudentFixture(page)
    const landingUrl = courseLandingUrl(authorSlug, courseSlug)

    // Записываемся / продолжаем
    await gotoHydrated(page, landingUrl)
    await page.waitForLoadState('networkidle')

    const continueBtn = page.getByRole('button', { name: 'Продолжить' })
    const enrollBtn = page.getByRole('button', { name: 'Записаться' })
    const alreadyEnrolled = await continueBtn.isVisible({ timeout: 3_000 }).catch(() => false)
    if (alreadyEnrolled) {
      await continueBtn.click()
    } else {
      await enrollBtn.click()
    }

    await expect(page).toHaveURL(new RegExp(`/learn/${courseId}/${lesson1Id}`), {
      timeout: 20_000,
    })
    await page.waitForLoadState('networkidle')

    // test-block виден
    const testBlock = page.locator('[data-type="test-block"]')
    await expect(testBlock).toBeVisible({ timeout: 8_000 })

    // Кнопка «Начать тест»
    await expect(testBlock.getByRole('button', { name: 'Начать тест' })).toBeVisible({
      timeout: 8_000,
    })
    await testBlock.getByRole('button', { name: 'Начать тест' }).click()

    // Счётчик вопросов
    await expect(page.getByText(/Вопрос \d+ из \d+/)).toBeVisible({ timeout: 10_000 })

    // Выбираем первый вариант ответа
    const firstRadio = page.locator('[role="radio"]').first()
    const firstCheckbox = page.locator('[role="checkbox"]').first()
    const radioCount = await firstRadio.count()
    if (radioCount > 0) {
      await firstRadio.click()
    } else {
      await firstCheckbox.click()
    }

    // Нажимаем «Завершить тест»
    await page.getByRole('button', { name: 'Завершить тест' }).click()

    // Результат inline: процент виден
    await expect(page.getByText(/%/).first()).toBeVisible({ timeout: 10_000 })
    await expect(
      page.getByText('Сдано').or(page.getByText('Не сдано')),
    ).toBeVisible({ timeout: 8_000 })
  })

  // -------------------------------------------------------------------------
  // Spec 5: завершение урока
  // -------------------------------------------------------------------------
  test('Spec 5: завершение урока — тост + badge', async ({ page }) => {
    const { courseId, lesson1Id, authorSlug, courseSlug } = await setupStudentFixture(page)
    const landingUrl = courseLandingUrl(authorSlug, courseSlug)

    await gotoHydrated(page, landingUrl)
    await page.waitForLoadState('networkidle')

    const continueBtn = page.getByRole('button', { name: 'Продолжить' })
    const enrollBtn = page.getByRole('button', { name: 'Записаться' })
    const alreadyEnrolled = await continueBtn.isVisible({ timeout: 3_000 }).catch(() => false)
    if (alreadyEnrolled) {
      await continueBtn.click()
    } else {
      await enrollBtn.click()
    }

    await expect(page).toHaveURL(new RegExp(`/learn/${courseId}/${lesson1Id}`), {
      timeout: 20_000,
    })
    await page.waitForLoadState('networkidle')

    // Кнопка «Завершить урок»
    const completeBtn = page.getByRole('button', { name: 'Завершить урок' })
    await expect(completeBtn).toBeVisible({ timeout: 8_000 })

    // Если урок уже завершён из предыдущего прогона — кнопка disabled, badge видна
    const isDisabled = await completeBtn.isDisabled()
    if (!isDisabled) {
      await completeBtn.click()
      // Тост «Урок завершён»
      await expect(page.getByText('Урок завершён').first()).toBeVisible({ timeout: 8_000 })
    }

    // После завершения: badge «Урок завершён» видна в основном контенте (не тост)
    const completedBadge = page.locator('[data-slot="badge"]').filter({ hasText: 'Урок завершён' })
    await expect(completedBadge).toBeVisible({ timeout: 5_000 })
  })

  // -------------------------------------------------------------------------
  // Spec 6: «Моё обучение» показывает запись на курс
  // -------------------------------------------------------------------------
  test('Spec 6: «Моё обучение» показывает карточку курса', async ({ page }) => {
    const { courseId, courseTitle, authorSlug, courseSlug } = await setupStudentFixture(page)
    const landingUrl = courseLandingUrl(authorSlug, courseSlug)

    // Убеждаемся, что записаны
    await gotoHydrated(page, landingUrl)
    await page.waitForLoadState('networkidle')

    const continueBtn = page.getByRole('button', { name: 'Продолжить' })
    const enrollBtn = page.getByRole('button', { name: 'Записаться' })
    const alreadyEnrolled = await continueBtn.isVisible({ timeout: 3_000 }).catch(() => false)
    if (!alreadyEnrolled) {
      await enrollBtn.click()
      // Дожидаемся урока (чтобы убедиться, что enrollment создан)
      await expect(page).toHaveURL(new RegExp(`/learn/${courseId}`), { timeout: 20_000 })
    }

    // Переходим в «Моё обучение»
    await gotoHydrated(page, '/learn')
    await page.waitForLoadState('networkidle')

    // Карточка курса с точным названием видна (включает уникальный ts)
    await expect(page.getByText(courseTitle)).toBeVisible({ timeout: 10_000 })

    // Кнопка «Продолжить» на карточке → ведёт на /learn/<courseId>
    const courseCard = page
      .locator('.overflow-hidden')
      .filter({ hasText: courseTitle })
      .first()
    await expect(courseCard.getByRole('link', { name: 'Продолжить' })).toBeVisible({ timeout: 5_000 })

    await courseCard.getByRole('link', { name: 'Продолжить' }).click()
    await expect(page).toHaveURL(new RegExp(`/learn/${courseId}`), { timeout: 15_000 })
  })
})
