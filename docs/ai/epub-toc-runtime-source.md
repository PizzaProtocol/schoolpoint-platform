# EPUB TOC — источник запуска и статус проверки (AI-doc)

Дата: 2026-10-12. Ветка: `feature/lesson-audio`. Проверка read-only, без сборки/тестов/линтеров.

## 1. Какой код обслуживает `localhost:3000` (FACT)

- `frontend/package.json`: `dev` = `vite`.
- `frontend/vite.config.ts`: `server.port = 3000`, `preview.port = 3002`, прокси `/api` → `localhost:8080`.
- `frontend/index.html` (dev): `<script src="/src/main.tsx">` — признак Vite dev.
- Процессы (наблюдение, без завершения):
  - PID 46517 — `node .../frontend/node_modules/.bin/vite`, cwd `frontend/`, LISTEN `[::1]:3000`.
  - PID 46537 — второй Vite dev из того же cwd, LISTEN `[::1]:3001`. Назначение не устанавливалось, не трогался.
  - Preview `:3002` не слушает.
  - Chrome имел ESTABLISHED-соединение к `:3000`.
- HTTP (curl, read-only):
  - `GET /` → 200, содержит `/@vite/client` + react-refresh = Vite dev, не `dist`.
  - `GET /src/features/lesson-editor/blocks/epub/LessonEpubHost.tsx` → 200, ~110 КБ, содержит `lesson-epub-toc-button` и `spine.items`.
- Вывод: **`:3000` отдаёт текущий source, включая фикс TOC. `dist`/preview к нему непричастны.**

## 2. `dist` stale — доказан, но нерелевантен для `:3000` (FACT)

- `frontend/dist/index.html` от 06.10; `LessonEpubHost.tsx` от 12.10.
- `grep lesson-epub-toc-button|lesson-epub-viewer` по `frontend/dist/assets` — пусто.
- `git status`: весь `frontend/src/features/lesson-editor/blocks/epub/` — untracked (`??`). EPUB живёт только в рабочем дереве, поэтому в `dist` его нет по построению.
- Для dev `:3000` это не причина «глав не видно».

## 3. Диагностика `sp.epub-toc-debug` (FACT)

- Отсутствует в дереве: `grep epub-toc-debug|TOC_RESOLVED|BOOK_OPENED` по `frontend/src` — только упоминания в `docs/ai/SESSION.md` и `docs/ai/epub-manual-verification.md`.
- `ls frontend/src/features/lesson-editor/blocks/epub/` — `epubTocDebug.ts` нет.
- История по SESSION: сессия «NOT RUN» добавила TEMP-DIAG TOC-001, сессия «VERIFIED» удалила её после подтверждения. Текущее дерево = «после удаления».
- Следствие: шаг «включить флаг и смотреть BOOK_OPENED/TOC_RESOLVED» из старой постановки **невыполним без новой временной инструментализации**.

## 4. Состояние кода TOC (FACT, source)

Файл: `frontend/src/features/lesson-editor/blocks/epub/LessonEpubHost.tsx`.

- Кнопка `lesson-epub-toc-button` (`~:694-704`): `disabled = phase !== 'ready' || toc.length === 0`, клик → `setTocAnchor`.
- Popover `lesson-epub-toc-popover` (`~:798-829`): `open = tocAnchor != null && toc.length > 0`, иерархия через `depth`, highlight текущей, собственный скролл.
- Резолв TOC (`~:312-394`): `flattenToc(nav.toc)` → spine-fallback при `flat<=1 && spine>1` → `resolveTocTargets(chapters, spineHrefs)`.
- Фикс spine-shape **на месте** (`~:326-344`): `book.loaded.spine` читается как массив ИЛИ `{items}`. Чистые helpers — в `epubLocation.ts` (`flattenToc`, `resolveTocTargets`, `shouldUseSpineFallback`, `buildSpineFallbackToc`, `resolveCurrentChapterIndex`, `chapterNeighborIndex`).
- Harness на месте: `frontend/e2e/epub-chapters-dock.html`, `epub-chapters-dock-entry.tsx`. Скриншоты `epub-toc-*.png` из SESSION в дереве отсутствуют.

## 5. Фикстура `minimal-book.epub` (FACT, побайтово)

- `frontend/e2e/fixtures/minimal-book.epub`: `mimetype`, `container.xml`, `content.opf`, `nav.xhtml`, `ch1.xhtml`, `ch2.xhtml`.
- OPF: EPUB3, manifest `nav` + `ch1` + `ch2`, spine `ch1→ch2`.
- `nav.xhtml`: «Глава 1» → `ch1.xhtml`, «Глава 2» → `ch2.xhtml`.
- Ожидание для исправленного кода: `total=2, usable=2, spine=2`, popover с двумя главами.

## 6. Что НЕ проверено (честно)

- Браузер: открытие EPUB в уроке, клик по кнопке, видимость popover, переход по главе, prev/next границы, reload, книга без TOC, ошибка загрузки, кэш/SW браузера.
- Пользовательский EPUB недоступен — проверена только фикстура (структура, не рендер).
- Не запускались: vitest, tsc, eslint, `vite build`, `vite preview`, Playwright — запрет scope без отдельного разрешения.

## 7. Следующий шаг (нужно разрешение)

Один инструментрованный dev-прогон без сборки, без завершения чужих процессов, на уже запущенном `:3000`:
1. Harness `epub-chapters-dock` + `minimal-book.epub`.
2. Клик `lesson-epub-toc-button` → popover виден → клик «Глава 2» → переход + заголовок + закрытие popover → prev/next границы.
3. Логировать только счётчики/booleans. Временную инструментализацию удалить после.

Без этого прогона статус: **источник `:3000` установлен и свежий, фикс в коде на месте, фикстура валидна, факт «главы видны» не доказан в текущей сессии.**

## 8. Связанные файлы

- `frontend/src/features/lesson-editor/blocks/epub/LessonEpubHost.tsx`
- `frontend/src/features/lesson-editor/blocks/epub/epubLocation.ts`
- `frontend/src/features/lesson-editor/blocks/epub/EpubBlock.tsx`
- `frontend/src/features/lesson-editor/blocks/epub/LessonEpubHost.chapters.test.tsx` (PREPARED, NOT RUN)
- `frontend/e2e/fixtures/minimal-book.epub`
- `frontend/e2e/epub-chapters-dock.html`, `frontend/e2e/epub-chapters-dock-entry.tsx`
- `docs/ai/epub-manual-verification.md` (§4c–4e), `docs/ai/SESSION.md` (сессии EPUB TOC), `docs/ai/lesson-editor.md` (EPUB-блок)
