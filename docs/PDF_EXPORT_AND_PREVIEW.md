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
