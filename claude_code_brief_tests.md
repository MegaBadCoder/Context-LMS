# Claude Code Brief: Модуль тестов

Техническое задание на реализацию релиза «Библиотека тестов» для LMS-платформы «Контекст». Описывает создание и редактирование тестов автором, prevue-режим и прохождение тестов студентом в контексте курса.

---

## 1. Контекст

- Стек: Vue 3 + Nuxt 3 (SSR), Supabase (PostgreSQL, Auth, RLS), Tailwind CSS.
- Схема БД: см. `schema.dbml`. Все таблицы и поля, упомянутые ниже, уже описаны там с примечаниями.
- Авторизация: Supabase Auth, `auth.uid()` возвращает id пользователя.
- Маркер «пользователь — автор»: запись `user_profiles` с непустым `slug`.

## 2. Используемые таблицы

Для модуля тестов задействованы следующие таблицы (создание тестов и прохождение):

| Таблица | Назначение |
|---|---|
| `tests` | Корневая сущность теста в библиотеке автора |
| `test_folders` | Папки для организации тестов в библиотеке (вложенность через parent_folder_id) |
| `test_questions` | Вопросы теста с типом и порядком |
| `test_answer_options` | Варианты ответа для single_choice и multiple_choice |
| `test_match_pairs` | Пары для matching-вопросов |
| `test_assignments` | Привязка теста к курсу/разделу/уроку (отдельный кейс, описан в курсах) |
| `test_attempts` | Попытка прохождения (course-attempt или preview) |
| `test_attempt_answers` | Ответы студента в рамках попытки |
| `course_enrollments` | Контекст прохождения для course-attempt (для preview не нужно) |

## 3. Алгоритм оценивания (центральная бизнес-логика)

Этот алгоритм используется при завершении попытки. Реализовать в виде функции (или Supabase RPC).

### 3.1 Формулы по типам вопроса

Для каждого вопроса в попытке вычисляются `points_earned` и `is_fully_correct`:

```
ПЕРЕМЕННЫЕ:
  C  — множество правильных «элементов» вопроса
  S  — множество выбранных студентом
  c  = |S ∩ C|   (число правильно выбранных)
  w  = |S \ C|   (число неправильно выбранных, только для choice-типов)
  k  — общее число опций в вопросе (только для choice-типов)
  |C| — число правильных элементов (== max за вопрос)

SINGLE_CHOICE:
  points_earned = 1, если c == 1
                  иначе 0
  |C| всегда = 1

MULTIPLE_CHOICE:
  points_earned = max(0, c − w × |C| / (k − |C|))
  
  Это Formula Scoring с калиброванным штрафом.
  Свойства:
    - выбор всех опций → 0 баллов (исключает spam-стратегию)
    - точный ответ → |C| баллов
    - частичный ответ без ошибок → c баллов
    - частичный с ошибками → 0..c баллов в зависимости от пропорции

MATCHING:
  points_earned = c   (число правильно сопоставленных пар)
  |C| = число пар в test_match_pairs
  Штрафа нет — структура вопроса исключает spam.

is_fully_correct = (points_earned == |C|)
```

### 3.2 Агрегация по попытке

```
score      = SUM(points_earned)   по всем активным вопросам попытки
max_score  = SUM(|C|)              по всем активным вопросам теста на момент попытки
percentage = ROUND(score / max_score × 100, 2)

Для course-attempt:
  is_passed = (percentage >= test_assignments.passing_score)
Для preview:
  is_passed = NULL
```

Важно: учитываются только вопросы с `is_active = true`. Скрытые вопросы не попадают ни в попытку, ни в подсчёт `max_score`.

---

## 4. Сценарии автора

### 4.1 Страница списка тестов `/studio/tests`

**Что показывает:**
- Заголовок «Мои тесты», справа кнопки «Создать папку» и «Создать тест».
- Слева — древовидная навигация папок (collapsible tree) с подсчётом тестов в каждой. Корневой узел «Все тесты» показывает все тесты автора без учёта папок.
- В основной области — содержимое выбранной папки: сначала подпапки (карточки или строки с иконкой папки), затем тесты.
- Хлебные крошки сверху показывают путь: «Все тесты / Программирование / Python».
- Карточка теста: название, описание (укорочено), количество вопросов, дата обновления, количество мест использования (через `test_assignments`), кнопки «Редактировать», «Preview», «Удалить», «Переместить».
- Карточка папки: название, иконка папки, число вложенных тестов (включая подпапки), кнопки «Открыть», «Переименовать», «Удалить».

**URL c глубокими ссылками:** `/studio/tests?folder={folder_id}` — открывает содержимое конкретной папки. `/studio/tests` без параметра — корень библиотеки.

**Drag-and-drop:**
- Тесты можно перетаскивать между папками (обновляется `tests.folder_id`).
- Папки можно перетаскивать в другие папки (обновляется `test_folders.parent_folder_id`), с проверкой на циклы.

**Запросы:**
- Дерево папок: `SELECT * FROM test_folders WHERE author_user_id = auth.uid()` + построение дерева на клиенте по `parent_folder_id`.
- Содержимое папки: `SELECT * FROM tests WHERE author_user_id = auth.uid() AND folder_id = ?` (или `IS NULL` для корня).
- Удаление папки: с подтверждением. Если внутри есть тесты или подпапки — спросить, переместить ли их в родительскую папку или отменить операцию.
- Удаление теста: с подтверждением, проверкой что нет активных `test_attempts` по нему.

### 4.2 Создание новой папки

**Минимальная форма (в модалке или inline):**
- Поле «Название» (required).
- Дропдаун «Родительская папка» — по умолчанию текущая папка (если автор находится в одной из них), иначе «В корне».
- Кнопка «Создать» — создаёт запись в `test_folders` с правильным `parent_folder_id`.

### 4.3 Создание нового теста `/studio/tests/new`

**Минимальная форма:**
- Поле «Название» (required).
- Поле «Описание» (optional, текст).
- Дропдаун «Папка» — по умолчанию текущая папка (если автор сейчас в одной из них), иначе «В корне». Можно поменять при создании.
- Чекбокс «Перемешивать вопросы при прохождении» (`shuffle_questions`).
- Кнопка «Создать» — после клика создаётся запись в `tests` с указанным `folder_id`, происходит redirect на `/studio/tests/{id}` для добавления вопросов.

### 4.4 Редактор теста `/studio/tests/{id}`

**Левая часть (или верх) — настройки теста:**
- Inline-редактирование названия (клик → input).
- Описание, чекбокс shuffle_questions.
- Сохранение по blur или с дебаунсом 500ms.
- Кнопки сверху-справа: «Preview» (открывает preview-режим), «Назад в библиотеку».

**Правая часть (или ниже) — список вопросов:**
- Каждый вопрос отображается компактной строкой: номер, текст вопроса (укорочённый), тип (бейдж), число вариантов/пар, флажок `is_active`.
- Drag-and-drop для изменения `order_index` (по перемещению пересохранять).
- На каждой строке кнопки: «Редактировать», «Скрыть/Показать» (toggle `is_active`), «Удалить».
- В конце списка кнопка «+ Добавить вопрос» с выпадающим меню типов: single_choice, multiple_choice, matching.

**Скрытие вопроса:**
- Toggle `is_active`. Скрытый вопрос остаётся в списке, но визуально приглушён, помечен «Скрыт».
- Скрытые вопросы не показываются студентам в новых попытках и не учитываются в `max_score`.

### 4.5 Редактор вопроса

Три типа — три формы. Открываются как модалка или отдельная подстраница `/studio/tests/{id}/questions/{qid}`. Общая часть для всех типов:

- Поле «Текст вопроса» (textarea, required).
- Селектор типа — **не редактируемый** после создания (тип определяет структуру связанных записей).
- Кнопки «Сохранить», «Отмена», «Удалить».

#### 4.5.1 single_choice

- Список вариантов в `test_answer_options`. Каждая строка: текстовое поле + радиокнопка «Правильный».
- Минимум 2 варианта, максимум 6 (валидация).
- Ровно один вариант должен быть помечен как `is_correct = true` (валидация на сохранении).
- Кнопка «+ Добавить вариант», крестик на каждой строке для удаления.

#### 4.5.2 multiple_choice

- Та же структура, что и single_choice, но вместо радиокнопок — чекбоксы «Правильный».
- Минимум 2 варианта (но обычно ≥ 3 чтобы был смысл), максимум 8.
- Минимум один вариант должен быть `is_correct = true`. Желательно ≥ 2 правильных и ≥ 1 неправильный (иначе формула штрафа делится на 0; см. ниже).

**Защита от деления на 0:** если `|C| == k` (все опции правильные) или `|C| == 0` (нет правильных), формула не работает.
- На сохранении валидация: для multiple_choice должно быть `0 < |C| < k`. Иначе ошибка валидации с понятным сообщением.

#### 4.5.3 matching

- Список пар в `test_match_pairs`. Каждая строка: два текстовых поля рядом (prompt_text слева, match_text справа).
- Минимум 2 пары, максимум 8.
- Уникальность: значения `match_text` в пределах одного вопроса должны быть уникальны (валидация на сохранении). Если автор вводит одинаковые правые значения — показывать ошибку с пояснением.
- Кнопка «+ Добавить пару», крестик на каждой строке.

### 4.6 Preview теста автором

**Запуск:** кнопка «Preview» в редакторе теста или из списка `/studio/tests`.

**Что происходит:**
1. Backend проверяет: `auth.uid() == tests.author_user_id`. Иначе 403.
2. Создаётся запись в `test_attempts`:
   - `test_id = test.id`
   - `user_id = auth.uid()`
   - `enrollment_id = NULL`
   - `assignment_id = NULL`
   - `attempt_number` — следующий по (`user_id`, `test_id`, `assignment_id IS NULL`).
3. Redirect на страницу прохождения (см. раздел 5.2), но с пометкой «Preview» в шапке.
4. После завершения попытки — обычный экран результатов (раздел 5.4), но без is_passed (показывается N/A).
5. Автор может перепройти неограниченно — нет лимита `max_attempts`.

**RLS-политика на INSERT в `test_attempts` для preview:**
```sql
CREATE POLICY test_attempts_insert_preview ON test_attempts FOR INSERT
  WITH CHECK (
    assignment_id IS NULL
    AND enrollment_id IS NULL
    AND user_id = auth.uid()
    AND test_id IN (SELECT id FROM tests WHERE author_user_id = auth.uid())
  );
```

---

## 5. Сценарии студента (прохождение в курсе)

### 5.1 Начало попытки

**Контекст:** студент находится на странице курса `/learn/{course_id}`, видит в навигации курса элемент-тест (через `test_assignments` с этим course_id/section_id/lesson_id).

**Клик на тест → endpoint `start_test_attempt(assignment_id)`:**

1. Проверки доступа (RLS + business logic):
   - У студента есть активная подписка с тарифом >= `required_tier_id` курса.
   - Существует `course_enrollments` для пары (student, course) со status='active'.
2. Подсчёт уже использованных попыток: `COUNT(test_attempts WHERE assignment_id = X AND user_id = me)`.
3. Если `count >= test_assignments.max_attempts` — ошибка «Попытки исчерпаны».
4. Иначе создаётся запись `test_attempts`:
   - `test_id = assignment.test_id`
   - `assignment_id = X`
   - `enrollment_id = (соответствующий course_enrollments.id)`
   - `attempt_number = count + 1`
5. Redirect на `/learn/tests/{attempt_id}`.

### 5.2 Страница прохождения `/learn/tests/{attempt_id}`

**Загрузка вопросов:**
- `SELECT * FROM test_questions WHERE test_id = ? AND is_active = true ORDER BY order_index`.
- Если у теста `shuffle_questions = true` — перемешиваем порядок локально (на клиенте, чтобы каждый студент видел разный порядок).
- Для каждого вопроса подгружаются связанные опции/пары:
  - single_choice/multiple_choice → `test_answer_options` (НЕ показывать `is_correct` клиенту!)
  - matching → `test_match_pairs`, причём `match_text` подгружаются И ПЕРЕМЕШИВАЮТСЯ на клиенте отдельно от `prompt_text`

**Отображение вопроса (по типам):**

**single_choice:** список радиокнопок с `option_text`. Студент выбирает один.

**multiple_choice:** список чекбоксов с `option_text`. Студент выбирает любое число. Помимо вариантов показать подсказку «Может быть несколько правильных ответов, штраф за неправильные».

**matching:** две колонки. Слева — `prompt_text` в порядке `order_index`. Справа — все `match_text` перемешанные. Drag-and-drop или dropdown под каждым prompt для выбора match.

**Навигация:**
- Кнопки «← Назад», «Вперёд →» или счётчик-номер вопроса + список «1, 2, 3...» для быстрого перехода.
- В каждый момент в localStorage или в backend сохраняется текущее состояние ответов (опционально — для надёжности можно сохранять каждый ответ сразу в `test_attempt_answers` как «draft», финализировать на submit).
- Таймер (если `test_assignments.time_limit_min` задан): обратный отсчёт сверху. При истечении — автоматический submit.

**Кнопка «Завершить попытку»:** в конце последнего вопроса или всегда видимая внизу.

### 5.3 Submit попытки

**При клике «Завершить»:**

1. Все ответы отправляются на backend.
2. Для каждого вопроса:
   - Записывается строка в `test_attempt_answers`:
     - `attempt_id`, `question_id`
     - `response_data` — JSON в формате согласно типу:
       - single_choice: `["option_id"]`
       - multiple_choice: `["option_id_1", "option_id_2", ...]`
       - matching: `{"pair_id_1": "выбранный match_text", "pair_id_2": "...", ...}`
     - `points_earned` — вычисляется по формуле из раздела 3.1.
     - `is_fully_correct` — `(points_earned == |C|)`.
3. По завершении всех вопросов обновляется `test_attempts`:
   - `finished_at = now()`
   - `score = SUM(points_earned)`
   - `max_score = SUM(|C|)` по активным вопросам
   - `percentage = score / max_score × 100`
   - `is_passed = (percentage >= passing_score)` для course-attempt, NULL для preview.
4. Если course-attempt и `is_passed = true` — обновить `course_progress` (отдельная процедура).
5. Redirect на страницу результатов.

### 5.4 Страница результатов `/learn/attempts/{attempt_id}`

**Шапка:**
- Название теста, дата прохождения.
- Большой итог: «Вы набрали X из Y баллов (Z%)».
- Бейдж «Пройдено / Не пройдено» (для course-attempt). Для preview — «Preview, без зачёта».

**Детализация по вопросам** (показывать только если `test_assignments.show_correct_answers` разрешает; для preview всегда показывать):

Для каждого вопроса:
- Текст вопроса, тип (бейдж).
- Что выбрал студент.
- Что правильно (если разрешено показывать).
- Баллы: «получено X из Y».
- Цвет: зелёный (полностью верно), жёлтый (частично), красный (0 баллов).

**Действия:**
- «Попробовать ещё раз» — если остались попытки. Создаёт новый `test_attempts` с `attempt_number + 1`.
- «Вернуться к курсу» — на `/learn/{course_id}` (для course) или «Вернуться в студию» (для preview).

---

## 6. RLS-политики

Минимальный набор политик для безопасности модуля тестов.

### test_folders
```sql
-- Только автор работает со своими папками
CREATE POLICY test_folders_author_all ON test_folders FOR ALL
  USING (author_user_id = auth.uid())
  WITH CHECK (author_user_id = auth.uid());
```

Дополнительная защита целостности (триггер): при INSERT/UPDATE в `tests.folder_id` проверять, что `test_folders.author_user_id` совпадает с `tests.author_user_id`. Иначе автор A мог бы положить свой тест в папку автора B.

### tests
```sql
-- SELECT: автор видит свои + студент видит только через test_assignments своих курсов
-- INSERT/UPDATE/DELETE: только автор
CREATE POLICY tests_author_all ON tests FOR ALL
  USING (author_user_id = auth.uid())
  WITH CHECK (author_user_id = auth.uid());

CREATE POLICY tests_select_via_assignment ON tests FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM test_assignments ta
    JOIN courses c ON c.id = COALESCE(ta.course_id, /* через section/lesson */)
    JOIN course_enrollments ce ON ce.course_id = c.id AND ce.user_id = auth.uid()
    WHERE ta.test_id = tests.id
  ));
```

### test_questions, test_answer_options, test_match_pairs
- SELECT: разрешён, если разрешён SELECT на родительский test.
- INSERT/UPDATE/DELETE: только автор теста.
- **Важно: не отдавать `is_correct` клиенту при отображении вопроса студенту.** Это реализуется либо отдельной view, либо фильтрацией в API-функции.

### test_attempts
```sql
-- Студент видит свои попытки
CREATE POLICY test_attempts_own ON test_attempts FOR SELECT
  USING (user_id = auth.uid());

-- Автор видит попытки по своим тестам (для аналитики)
CREATE POLICY test_attempts_author_view ON test_attempts FOR SELECT
  USING (test_id IN (SELECT id FROM tests WHERE author_user_id = auth.uid()));

-- INSERT для course-attempt: проверка подписки и enrollment
CREATE POLICY test_attempts_insert_course ON test_attempts FOR INSERT
  WITH CHECK (
    user_id = auth.uid()
    AND assignment_id IS NOT NULL
    AND enrollment_id IS NOT NULL
    AND EXISTS (SELECT 1 FROM course_enrollments WHERE id = enrollment_id AND user_id = auth.uid())
  );

-- INSERT для preview: только автор своего теста
CREATE POLICY test_attempts_insert_preview ON test_attempts FOR INSERT
  WITH CHECK (
    user_id = auth.uid()
    AND assignment_id IS NULL
    AND enrollment_id IS NULL
    AND test_id IN (SELECT id FROM tests WHERE author_user_id = auth.uid())
  );
```

### test_attempt_answers
- SELECT: тот же RLS что у родительского attempt.
- INSERT/UPDATE: только владелец попытки (`auth.uid() = attempts.user_id`) и только пока `finished_at IS NULL`.

---

## 7. Триггеры на уровне БД

### Целостность course-attempt
```sql
CREATE OR REPLACE FUNCTION check_test_attempt_integrity() RETURNS TRIGGER AS $$
BEGIN
  IF NEW.assignment_id IS NOT NULL THEN
    -- проверка: assignment.test_id совпадает с attempt.test_id
    IF (SELECT test_id FROM test_assignments WHERE id = NEW.assignment_id) != NEW.test_id THEN
      RAISE EXCEPTION 'test_attempts.test_id must match assignment.test_id';
    END IF;
    -- проверка: enrollment относится к курсу assignment
    -- (через course_sections / lessons для section/lesson assignments)
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_test_attempt_integrity 
  BEFORE INSERT OR UPDATE ON test_attempts
  FOR EACH ROW EXECUTE FUNCTION check_test_attempt_integrity();
```

### Валидация ответов на вопрос
- single_choice: ровно один is_correct.
- multiple_choice: 0 < число is_correct < общее число опций.
- matching: все match_text уникальны в пределах question_id.

Можно реализовать триггерами на `test_answer_options` и `test_match_pairs`, или на уровне функции сохранения вопроса.

---

## 8. Что должно работать (smoke test)

После реализации проверить:

1. Автор может создать тест, добавить вопросы трёх типов, отредактировать, удалить.
2. Автор может скрыть вопрос (`is_active = false`), и он перестаёт показываться в новых попытках, но прошлые сохраняют свои результаты.
3. Автор может создать папку, вложить в неё подпапки, переместить тест в папку и обратно, переименовать и удалить папку.
4. Защита от циклов в папках работает: попытка переместить папку в её же потомка отклоняется.
5. RLS не позволяет автору положить свой тест в чужую папку (или наоборот).
6. Автор может запустить preview своего теста, пройти его, увидеть результаты с правильными ответами.
7. Студент через course-context может пройти тест (когда test_assignments будет реализован):
   - single_choice оценивается 0 или 1.
   - multiple_choice со спам-стратегией (все галки) даёт 0 баллов.
   - matching даёт пропорциональный балл за число правильных пар.
8. На странице результатов формула отображается корректно, дробные баллы выводятся с двумя знаками.
9. Студент НЕ ВИДИТ поле `is_correct` опций в API-ответах при прохождении.
10. RLS не позволяет одному студенту увидеть попытки другого студента.
11. Автор видит попытки своих тестов (для аналитики), но не других.

---

## 9. Что НЕ входит в этот релиз

Сознательно отложено на следующие итерации:

- Отвлекатели для matching (`test_match_distractors`).
- Расширенные типы вопросов (заполни пропуск, текстовый ответ).
- Импорт/экспорт тестов.
- Совместное редактирование.
- Версионирование тестов (когда автор меняет тест, сохранять снэпшот для уже выданных попыток).
- Отдельная страница аналитики для автора по результатам.
- Уведомления о результатах.
