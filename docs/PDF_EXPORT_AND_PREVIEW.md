# Экспорт и предпросмотр документов в PDF

Универсальная подсистема предпросмотра и экспорта документов в PDF. Модуль `document-export` используется тремя редакторами: Lesson Editor, Task Editor и Exercise Editor (Content Studio).

## Архитектура

PDF-экспорт **не использует** клиентские библиотеки (jsPDF, pdfmake, html2canvas). Генерация PDF выполняется **серверно** через renderer-service (Playwright). Браузерная пагинация для предпросмотра реализована через **Paged.js**.

```
Domain Model → Mapper → ExportDocument → Renderer (HTML) → Preview (Paged.js) / PDF (Playwright)
```

---

## Структура модуля `src/features/document-export/`

### Типы

| Файл | Описание |
|------|----------|
| `types/ExportDocument.ts` | Каноническая модель `ExportDocument` — промежуточное представление, потребляемое и preview, и PDF-рендерером. Определяет типы блоков урока (`ExportLessonBlock`), вопросы упражнений (`ExportQuestion`), inline-узлы, марки, аудиторию (`TEACHER`/`STUDENT`). |
| `types/pagedjs.d.ts` | TypeScript-определения типов для Paged.js. |

### API

| Файл | Описание |
|------|----------|
| `api/documentExportApi.ts` | Клиентский интерфейс для backend API. Методы: `getExerciseExportDocument(exerciseId, audience, questionIds?)`, `getLessonExportDocument(lessonId, audience, topicId?)`. |

### Хуки

| Файл | Описание |
|------|----------|
| `hooks/usePdfExport.ts` | Хук для серверной генерации PDF. Отправляет HTML на `${VITE_RENDERER_SERVICE_URL}/render/pdf`, получает Blob, запускает скачивание. Возвращает `exportPdf`, `isExporting`, `error`, `progress`. |
| `hooks/useDocumentExport.ts` | Хук загрузки данных документа. Два подхода: (1) клиентская маппинг из editor state, (2) backend API. Предоставляет `generateFromExercise`, `generateFromLesson`, `fetchExerciseFromApi`, `fetchLessonFromApi`, `fetchLessonForExport`, `fetchExerciseForExport`. |

### Компоненты

| Файл | Описание |
|------|----------|
| `components/ExportPdfButton.tsx` | Кнопка экспорта с выпадающим меню. Варианты: все вопросы / выбранные, для учеников / с ответами. Основной клик — экспорт для STUDENT (все вопросы). |
| `components/DocumentPreview.tsx` | Диалог предпросмотра. Рендерит HTML в iframe, применяет Paged.js для пагинации. Переключатель аудитории (Преподаватель/Ученик). Кнопка «Скачать PDF». |
| `components/ExportPdfButton.test.tsx` | Тесты кнопки экспорта. |
| `components/DocumentPreview.test.ts` | Тесты диалога предпросмотра. |

### Мапперы (Domain → ExportDocument)

| Файл | Описание |
|------|----------|
| `mappers/exerciseMapper.ts` | `mapExerciseToExportDocument(exercise, questions, audience)` — конвертирует упражнение и его вопросы в ExportDocument. Поддерживает все типы вопросов: SINGLE_CHOICE, MULTIPLE_CHOICE, TRUE_FALSE, SHORT_TEXT, NUMBER, EXPRESSION, INPUT, MATCHING, ORDERING, FILL_IN_BLANKS, FILL_GAPS. Фильтрация по аудитории: STUDENT — без ответов, TEACHER — с ответами. |
| `mappers/exerciseMapper.test.ts` | Тесты маппера упражнений. |
| `mappers/lessonMapper.ts` | `mapLessonToExportDocument(title, blocks)` — конвертирует блоки урока (TEXT, HEADING, QUOTE, CALLOUT, DIVIDER, MATH, YOUTUBE, IMAGE, FILE) в ExportDocument. Разрешает ассеты в data: URI через `resolveAssetToDataUrl`. |
| `mappers/lessonMapper.test.ts` | Тесты маппера уроков. |

### Рендерер (HTML)

| Файл | Описание |
|------|----------|
| `renderer/htmlRenderer.ts` | `renderToHtml(doc)` — генерирует полностью самодостаточный HTML-документ. Используется и для preview, и для PDF. Включает inline CSS, KaTeX для математики. Безопасность: HTML-escaping, валидация URL-схем (только http/https/mailto), валидация CSS-цветов, data: URI только для изображений. |
| `renderer/htmlRenderer.test.ts` | Тесты рендерера. |
| `renderer/katexFontsInlined.ts` | Инлайн CSS шрифтов KaTeX (base64woff2) для автономного HTML. |

### Стили

| Файл | Описание |
|------|----------|
| `styles/documentExport.css.ts` | CSS-стили документа в виде строки. A4 формат, стили для заголовков, блоков, callout, math, изображений, вопросов (choice, open, matching, ordering), Paged.js контейнеров, print-override. |
| `styles/documentExport.css.test.ts` | Тесты стилей. |

### Резолвер ассетов

| Файл | Описание |
|------|----------|
| `assetResolver.ts` | `resolveAssetToDataUrl(assetRef)` — конвертирует ссылки на ассеты в data: URI. Две категории: (1) статические PNG-иконки из `public/assets/third-party/fluent-emoji/`, (2) аутентифицированные медиа-ассеты уроков (UUID v4 → backend API). Кэширование. Ограничение размера: 10 MB. |
| `assetResolver.test.ts` | Тесты резолвера. |

### Интеграционные тесты

| Файл | Описание |
|------|----------|
| `integration/pdf-generation.test.ts` | Playwright-тесты генерации PDF (серверный renderer-service). |

### Точка входа

| Файл | Описание |
|------|----------|
| `index.ts` | Публичный API модуля. Экспортирует типы, мапперы, рендерер, резолвер ассетов, стили, API. |

---

## Статические ассеты

| Файл | Описание |
|------|----------|
| `public/assets/paged.polyfill.js` | Paged.js polyfill для браузерной пагинации. Загружается в iframe при предпросмотре. |

---

## Файлы-потребители (интеграция с редакторами)

### Lesson Editor

| Файл | Как использует document-export |
|------|-------------------------------|
| `src/features/lesson-editor/components/LessonEditorHeader.tsx` | Кнопки предпросмотра и PDF-экспорта для уроков. |
| `src/features/lesson-editor/components/LessonEditorHeader.test.tsx` | Тесты заголовка. |
| `src/features/lesson-editor/api/lessonDocumentDto.ts` | DTO урока (не экспортируется напрямую). |
| `src/features/lesson-editor/api/lessonDocumentApi.ts` | API урока. |
| `src/features/lesson-editor/api/lessonDocumentKeys.ts` | React Query ключи. |
| `src/features/lesson-editor/hooks/useLessonDocument.ts` | Хук документа урока. |
| `src/features/lesson-editor/components/LessonDocumentRenderer.tsx` | Рендерер контента урока в редакторе. |
| `src/features/lesson-editor/blocks/file/FileBlock.tsx` | Блок файла в уроке. |

### Task Editor

| Файл | Как использует document-export |
|------|-------------------------------|
| `src/features/task-editor/components/TaskEditorHeader.tsx` | Кнопки предпросмотра и PDF-экспорта для заданий. |
| `src/features/task-editor/hooks/useTaskDocument.ts` | Хук документа задания. |

### Content Studio (Exercise Editor)

| Файл | Как использует document-export |
|------|-------------------------------|
| `src/features/content-studio/exercises/pages/ExerciseEditorPage.tsx` | Страница редактора упражнений с экспортом. |
| `src/features/content-studio/exercises/pages/ExerciseEditorPage.test.tsx` | Тесты страницы. |
| `src/features/content-studio/exercises/components/QuestionComposer.tsx` | Композитор вопросов с превью. |
| `src/features/content-studio/exercises/components/QuestionComposer.test.tsx` | Тесты композитора. |
| `src/features/content-studio/activities/types/Activity.ts` | Типы активностей (определяет DOCUMENT activity type). |

---

## Зависимости (package.json)

| Пакет | Тип | Назначение |
|-------|-----|------------|
| `pagedjs` ^0.4.3 | runtime | Paged.js — браузерная пагинация для предпросмотра |
| `katex` ^0.18.2 | runtime | KaTeX — рендеринг математических формул |
| `@types/katex` ^0.16.8 | devDep | Типы TypeScript для KaTeX |
| `@playwright/test` ^1.62.1 | devDep | Playwright — интеграционные тесты PDF-генерации |

---

## Поток данных

### Предпросмотр (клиентский)

1. Редактор (Lesson/Exercise) получает данные из backend API
2. `useDocumentExport` → маппер (`mapLessonToExportDocument` / `mapExerciseToExportDocument`)
3. `ExportDocument` → `renderToHtml()` → HTML-строка
4. `DocumentPreview` создаёт iframe, записывает HTML
5. Paged.js пагинирует контент в iframe
6. Пользователь видит предпросмотр с переключателем аудитории

### PDF-экспорт (серверный)

1. `useDocumentExport` получает `ExportDocument`
2. `usePdfExport.exportPdf(doc)` → `renderToHtml(doc)` → HTML
3. POST на `${VITE_RENDERER_SERVICE_URL}/render/pdf` (по умолчанию `http://localhost:3001/render/pdf`)
4. Renderer-service (Playwright) открывает HTML, генерирует PDF
5. PDF Blob → скачивание через `<a download>`

---

## Конфигурация

| Переменная | Значение по умолчанию | Описание |
|------------|----------------------|----------|
| `VITE_RENDERER_SERVICE_URL` | `http://localhost:3001` | URL сервиса для серверной генерации PDF |

### Запуск renderer-service (обязательное условие экспорта)

PDF-экспорт **не работает без запущенного renderer-service**: фронтенд
обращается к нему напрямую из браузера (`fetch` на `/render/pdf`), а не через
backend. Если сервис не запущен, запрос падает на уровне сети
(`ERR_CONNECTION_REFUSED`), и пользователь получает сообщение
«Не удалось создать PDF. Попробуйте ещё раз позже».

Сервис лежит в `renderer-service/` (Express + Playwright) и по умолчанию
слушает порт `3001` (`renderer-service/.env`: `PORT=3001`).

```bash
cd renderer-service
npm install          # один раз
npm run dev          # разработка (tsx watch)
# или
npm run build && npm start   # прод-сборка и запуск
```

Проверка готовности:

```bash
curl http://localhost:3001/health
# {"status":"ok","service":"renderer-service"}
```

### CORS: разрешённые origin

Фронтенд вызывает renderer **из браузера** (не через backend), поэтому сервис
должен отвечать заголовком `Access-Control-Allow-Origin`, равным origin
запроса, — и только для origin из allow-list.

| Переменная | Назначение |
|------------|------------|
| `CORS_ORIGINS` | Список через запятую: `http://localhost:3000,http://localhost:5173` (значение по умолчанию — то же) |
| `CORS_ORIGIN` | Устаревшее имя для одного origin — поддерживается как fallback, если `CORS_ORIGINS` не задан |

Значения по умолчанию покрывают оба локальных frontend-origin проекта
(vite dev — `:3000`, vite preview — `:5173`). Если фронтенд запущен на другом
порту (vite поднимает следующий свободный), origin нужно добавить в
`CORS_ORIGINS` и перезапустить сервис.

Правила:

- `Access-Control-Allow-Origin` **эхом** повторяет origin разрешённого запроса.
  Фиксированное значение или `*` ломает экспорт: браузер отклоняет ответ с
  сообщением «the value of 'Access-Control-Allow-Origin' has a value … that is
  not equal to the supplied origin»;
- запрос с неразрешённого origin **не** получает заголовка разрешения ( ответ
  отклоняется CORS-слоем, браузер блокирует вызов);
- preflight `OPTIONS /render/pdf` обрабатывается CORS-middleware и отвечает
  204 с `Access-Control-Allow-Methods` (включая POST) и
  `Access-Control-Allow-Headers` (content-type, authorization).

### Ловушка устаревшей сборки

`dist/` в `renderer-service/` — под gitignore, поэтому изменение `src/` **не
попадает в исполняемый артефакт**, пока его не пересобрали. Запущенный старый
`dist/index.js` молча использует прежнюю конфигурацию: именно так сервис
ответил фиксированным origin вместо allow-list и заблокировал экспорт из
браузера.

`npm start` теперь перед стартом проверяет свежесть сборки
(`scripts/ensure-build.mjs`): если `src/` новее `dist/` — сборка выполняется, а
при ошибке сборки запуск прерывается (устаревший артефакт не используется
молча). В Docker-образе сборка выполняется на этапе сборки образа, поэтому
проверка ничего не делает.

При старте сервис печатает эффективный allow-list — расхождение с origin,
который использует фронтенд, видно сразу в логе сервиса:

```
Renderer service: allowed CORS origins: http://localhost:3000, http://localhost:5173
```

Замечания по окружению:

- сервис **не входит** в `backend/docker-compose.yml` (там только Postgres) —
  его нужно поднимать отдельно;
- адрес `http://localhost:3001` — дефолт проекта и фронтенда
  (`VITE_RENDERER_SERVICE_URL` в `frontend/.env` не задан → используется
  дефолт), самовольная замена адреса без проверки конфигурации недопустима;
- `CORS_ORIGINS` сервиса (`renderer-service/.env`) должен включать адрес
  фронтенда (`http://localhost:3000` для vite dev, `http://localhost:5173` для
  vite preview);
- для рендера нужны браузеры Playwright: `npx playwright install chromium`.

---

## Фирменная идентификация документа

Каждый выгружаемый документ начинается с **фирменного блока**: логотип
SchoolPoint и название (`.document-brand` в общем шаблоне страницы,
`renderToHtmlPage`). Бренд:

- размещён **один раз**, до заголовка документа (название урока/упражнения
  остаётся главным заголовком — `<h1 class="document-title">`);
- не создаёт второго конкурирующего заголовка и не занимает много места
  (логотип 36 px, отступ снизу 14 px);
- логотип встроен в HTML как **data URI** (`virtual:schoolpoint-logo` —
  виртуальный модуль Vite-плагина `schoolpoint-logo-data-uri`), поэтому
  документ самодостаточен: renderer-service открывает HTML без base URL и без
  сети, внешних картинок в выгрузке нет.

### Баллы в печати

Количество баллов в PDF **не выводится**: в версии для ученика оно лишнее, а
контракт документа не различает аудитории (указание аудитории в экспортном
DTO — это изменение backend API, которое вне текущей фазы). Данные о баллах в
модели задания сохраняются и используются в редакторе; в печати просто не
показываются.

## Обработка ошибок экспорта

Экспорт — цепочка из трёх шагов, и каждый шаг может оборваться:

```
1) GET  /api/v1/lessons/{id}/export-document  → документ (ExportDocument)
2) POST /render/pdf                            → PDF (renderer-service)
3) ответ → Blob → object URL → скачивание
```

Шаг 1 выполняет `useDocumentExport` (`fetchLessonForExport` /
`fetchExerciseForExport`), шаги 2–3 — `usePdfExport`. Обе части переводят сбой
в короткое понятное сообщение и показывают его через общий нотификатор
(`useNotifier` → Snackbar приложения). Технические детали (адрес сервиса,
HTTP-статус, `TypeError: Failed to fetch`, `ERR_CONNECTION_REFUSED`, стек) —
пользователю не показываются, они уходят в консоль через `reportAsyncFailure`.

| Ситуация | Сообщение пользователю |
|----------|------------------------|
| Данные документа получить не удалось (backend недоступен, 5xx, 404, нет прав) | «Не удалось создать PDF: не удалось получить данные документа. Попробуйте ещё раз позже» |
| Сервис рендеринга недоступен (сеть, сервис не запущен), ответ 5xx / 429 / 408 / 404 | «Не удалось создать PDF. Попробуйте ещё раз позже» |
| Документ отклонён сервисом (4xx: слишком большой HTML, неподдерживаемое содержимое) | «Не удалось создать PDF: документ не удалось обработать. Повторите попытку или упростите содержимое урока.» |
| Ответ сервиса не является PDF (пустое тело, чужой формат) | «Не удалось создать PDF. Попробуйте ещё раз позже» |
| Скачивание запущено (клик по blob-ссылке выполнен) | «Скачивание PDF начато. Если файл не появился, разрешите скачивание в браузере и повторите экспорт» — информационное, не подтверждение сохранения |

Страница не может узнать, сохранил ли браузер файл: события завершения
скачивания у веб-страницы нет, а `link.click()` подтверждает только отправку
команды. Поэтому после валидного клика показывается **информационное**
сообщение, которое не утверждает, что файл уже сохранён. Промис `exportPdf`
**разрешается** при ошибке (сообщение отдаётся через `error` и нотификатор) —
иначе отказ превращался бы в необработанное исключение из `void`-обработчика
кнопки экспорта.

Перед кликом проверяется сама команда скачивания: ссылка должна быть
blob-адресом, а `download` — непустым. Иначе браузер молча проигнорирует клик,
и сообщение о запуске было бы ложным. Ответ сервиса тоже проверяется до
скачивания: пустое тело или файл не с сигнатурой `%PDF-` считаются сбоем —
пользователь не получает «скачанный» пустой или испорченный `.pdf`.

object URL не освобождается по таймеру. Момент, когда браузер закончил читать
blob, странице неизвестен (диалог «спросить, куда сохранять», проверка
расширением, отложенный старт загрузки), поэтому таймер либо отменял медленное
скачивание, либо освобождал URL слишком поздно. URL живёт достоверно ненужный
срок: до следующего экспорта (предыдущий файл уже не нужен) и до `pagehide`
(выгрузка страницы). Если клик выбросил исключение — скачивание не запущено,
URL освобождается сразу.

### Блоки без печатного представления

Блок урока, у которого нет печатного представления (`ACTIVITY_REFERENCE`,
`DRAWING`, `AUDIO`, `PDF`, `EPUB`), **пропускается** — и одинаково для обеих
аудиторий. Раньше такой блок приводил к исключению и HTTP 500 на всём
экспорте: одна неподдерживаемая секция урока делала недоступным PDF целиком
(и у версии для учеников, и у версии с ответами). Теперь экспорт урока с
такими блоками работает, а сами блоки в документ не попадают.

### Документ без названия

API отдаёт `title` только когда он заполнен (`@JsonInclude(NON_NULL)`), поэтому
у урока без названия поле отсутствует. Рендерер и экспорт это переживают:
в документе печатается «Без названия», файл получает осмысленное имя.

---

## Блоки `QUESTION_REFERENCE` в печати

Блок `QUESTION_REFERENCE` встроенного в урок задания печатается как
**название задания + тело задания**. Для ученика тело — это задание
без правильных ответов; для учителя дополнительно печатается эталонный ответ.

- Блок в уроке хранит только ссылку (`data.questionId`), поэтому текст задания
  для экспорта разрешает backend: `DocumentExportService` собирает вопросы, на
  которые ссылаются блоки, и передаёт их в `LessonExportService`.
- Структурированный `content` версии вопроса (TEXT / MATH / INPUT) даёт
  последовательность текста и места ввода; INPUT печатается линией
  (`.answer-blank`), правильный ответ попадает в документ только для аудитории
  TEACHER.
- Задание **«Соберите предложение»** (`SENTENCE_BUILDER`) не имеет пропусков:
  его тело — набор слов, из которых ученик составляет предложение
  (`·`-разделитель). Порядок слов в источнике — это и есть ответ задания,
  поэтому печатный набор упорядочен по идентификатору слова: он не читается
  как готовое предложение (так же, как интерактивная карточка перемешивает
  слова) и остаётся воспроизводимым — повторный экспорт даёт тот же результат.
  Само каноническое предложение — это **ответ** задания: ученику оно не
  показывается, учителю возвращается отдельным полем `answer`. У задания без
  набора слов (оно может быть опубликовано — публикация содержимое этого типа
  не проверяет) тело пустое: каноническое предложение в тело не подставляется
  никогда.
- Название задания печатается по его типу (как в карточке редактора):
  «Заполнить пропуски», «Соберите предложение», «Поле ввода» и т. д.; авторское
  название используется, если оно осмысленное (не автосгенерированное
  «Вопрос N»). Баллы задания в печать не выводятся (см. «Баллы в печати»).
- **Задание «Соберите предложение»** дополнительно получает **свободную
  горизонтальную линию** под набором слов — ученик пишет составленное
  предложение от руки (одно предложение — одна линия). Это печатная линия
  (`.question-reference-answer-line`), а не поле ввода браузера.
- Вопрос без структурированного содержимого печатается обычным текстом
  задания; недоступный вопрос — текстом «Вопрос недоступен» (как в карточке
  редактора). Отсутствие вопроса **не ломает** экспорт урока.
- Локальные ответы, введённые в редакторе, в экспорт **не попадают**: они
  живут в состоянии компонента карточки и не сохраняются.
- Интерактивность HTML-полей в печать не переносится: PDF — печатный документ,
  в нём ответы не заполняются.
- Контракт блока: `ExportLessonBlockResponse.QuestionReferenceBlock`
  (`questionType`, `title`, `points`, `answer`, `children`).

### Оформление заданий в печати

Задание печатается **как обычный блок учебного листа** — без карточки, без
внешней рамки, без фоновой заливки и без скруглений (тот же приём, что у
вопросов упражнения, `.question`): вертикальный отступ между соседними
заданиями, тонкий нижний разделитель, сохранённая иерархия «заголовок →
условие → содержимое». Оформление задано стилями печати
(`documentExport.css.ts`), а не разметкой, поэтому правка оформления не
затрагивает Canvas, редактор урока и интерактивный предпросмотр.

---

## Безопасность

- HTML-escaping всего текста и атрибутов
- URL-схемы ссылок ограничены: http, https, mailto (блокировка javascript:, data:, file:)
- CSS-цвета валидируются: hex, rgb/rgba, ограниченный набор именованных цветов
- `fontSize` валидируется: конечное, положительное число в диапазоне 1–200px
- Изображения только как data: URI (asset resolver гарантирует)
- YouTube-блоки — безопасные плейсхолдеры (без внешних iframe)
- Ассеты: максимум 10 MB, разрешённые MIME-типы (image/png, jpeg, gif, webp)
- Авторизация: Bearer token передаётся в заголовке при обращении к renderer-service
