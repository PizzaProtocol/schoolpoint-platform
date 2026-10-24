# Pinned Audio и жизненный цикл PDF-панели (Lesson Editor)

Канонический архитектурный документ подсистемы. Статус разделов помечен явно:
**FACT (код)** — сверено с рабочим деревом при создании документа;
**HIST (история)** — зафиксировано в сессиях разработки, относится к своему этапу;
**OPEN** — требует проверки, не утверждается.

> Приоритет источников: текущий исходный код > данный документ. При расхождении
> действует код, а расхождение должно быть задокументировано (см. §12).

## 1. Purpose and scope

### 1.1. Назначение
Документ описывает, как в Lesson Editor живут закреплённые аудиоплееры
(`pinned === true`), как они раскладываются относительно PDF-блока, какие
состояния проходит PDF-панель (closed / collapsed-inline / docked /
takeover), как PDF-рантайм переживает переезды между inline-якорем и доком
без ремаунта и как вертикальная геометрия блоков корректируется по живым
DOM-замерам.

### 1.2. Границы ответственности
В scope: AUDIO-блок и `SchoolPointAudioPlayer` (только интеграция, не
внутренности плеера); флаг `pinned`; `PinnedAudioArea` (верхний и нижний
слоты); вертикальный стек (`alignBlocksVertically`, коррекции, settle-poll);
`LessonPdfHost`, портал и transplant; состояния PDF-панели; `PdfNode` /
`PdfBlock` в части expand/collapse/delete; удаление PDF и состояние панели.

Вне scope: внутренности `SchoolPointAudioPlayer` (MSE/wavesurfer — см.
`frontend.md`); `pdf-form` (редакторное ядро); exercise-квизы и
`InteractivePdfOverlayLayer` (отдельный механизм пина карточек
вопросов — `components/InteractivePdfOverlayLayer.tsx`, к Audio-пину
отношения не имеет); бэкенд целиком, кроме JSON-схем блоков и
`lesson_editor_state`; PDF-экспорт.

### 1.3. Связанная документация
- `docs/ai/lesson-editor.md` — редактор уроков, AUDIO-блок, Dynamic Flow.
- `docs/ai/lesson-pdf.md` — глубокий референс интеграции Lesson PDF
  (док, портал, персистентность состояния панели).
- `docs/ai/frontend.md` — аудиоплеер (`shared/audio`), стек фронтенда.
- `docs/ai/database.md` — `lesson_document`, `lesson_editor_state`.
- `docs/ai/SESSION.md` — журнал сессий (первичная история фаз ниже).

### 1.4. Когда читать обязательно
ИИ-агент обязан прочитать этот документ ПЕРЕД любым изменением файлов:
`components/PinnedAudioArea.tsx`, `components/LessonEditor.tsx`,
`components/PdfPanelDock.tsx`, `components/PdfNode.tsx`,
`components/CanvasViewport.tsx` (stack-эффект, drag-lock),
`blocks/pdf/LessonPdfHost.tsx`, `blocks/pdf/PdfBlock.tsx`,
`blocks/pdf/pdfBlockCommands.ts`, `model/pdfPanelStore.ts`,
`model/blockLayout.ts` (цепочка, коррекции, poll),
`model/editorStore.ts` (`setAudioPinned`, `deleteBlock`),
`model/canvasAdapter.ts` (проекция), `model/adapters.ts` (санитизация),
`backend/src/main/resources/document-schema/block-audio.json`.

## 2. Current architecture

### 2.1. Компоненты сверху вниз — FACT (код)

1. **Страница** `features/lesson-editor/pages/LessonEditorPage.tsx`:
   загрузка урока/документа, автосейв, шапка, `LessonEditor`,
   `PdfFullscreenPortal` (MUI `Dialog fullScreen` для exercise-PDF —
   отдельная подсистема, закреплённую зону перекрывает; вне scope).
2. **Корень** `components/LessonEditor.tsx`: flex-колонка
   `[PinnedAudioArea slot="top"] → content-row → [PinnedAudioArea slot="bottom"]`.
   Content-row: слот панели (только когда docked) + обёртка холста
   (`data-testid="lesson-canvas"`, в takeover `display: none`, иначе `flex`).
3. **Бэнды** `components/PinnedAudioArea.tsx` (`slot="top"|"bottom"`):
   вне `CanvasViewport`/`ReactFlowProvider`; `position: relative`,
   `zIndex: 10`; `flexDirection: column`; `maxHeight: 288`,
   `overflowY: auto`, `overflowX: hidden`; верх — `borderBottom`,
   низ — `borderTop`. Пустой слот возвращает `null` (нулевой след в DOM).
4. **Холст** `components/CanvasViewport.tsx`: `ReactFlowProvider` +
   ReactFlow; проекция `documentBlocksToCanvasNodes` (pinned-AUDIO
   исключаются); drag-lock раскрытого блока; stack-эффект тоглов +
   settle-poll.
5. **Ноды**: `PdfNode.tsx` (скрытие `display: none` + `aria-hidden`
   только когда docked; иначе обычная видимая нода), `AudioNode.tsx` и др.
6. **PDF-хост** `blocks/pdf/LessonPdfHost.tsx`: владеет скачиванием,
   `usePdfDocument`, сидом рантайма и обратным коммитом слайса;
   вьювер — портал в стабильный бокс (`useStablePortalBox`).
7. **Сторы**: `model/editorStore.ts` (документ, `setAudioPinned`,
   `deleteBlock` с panel-hygiene); `model/pdfPanelStore.ts`
   (`expandedBlockId`, `dock`, `isMaximized`, `isCollapsed`,
   селекторы `isPdfTakeover()`, `isPdfDocked()`).
8. **Геометрия** `model/blockLayout.ts`: `alignBlocksVertically`,
   `computeVerticalStackCorrections`, `createSettlePoll`, константы
   (`STACK_GAP = 16`, `VERTICAL_FLOW_GAP = 24`,
   `COLLAPSED_PDF_HEIGHT = 48`, `AUDIO_STACK_HEIGHT = 64`).

```mermaid
flowchart TB
    Page["LessonEditorPage"]
    Editor["LessonEditor<br/>(flex column)"]
    BandTop["PinnedAudioArea slot=top<br/>(zIndex 10, maxH 288, scroll)"]
    Row["content row"]
    Slot["pdf-panel-slot<br/>(только docked)"]
    Dock["PdfPanelDock"]
    CanvasWrap["lesson-canvas wrapper<br/>(takeover: display none)"]
    RF["CanvasViewport<br/>(ReactFlowProvider)"]
    Nodes["PdfNode / AudioNode / ..."]
    Host["LessonPdfHost<br/>(портал в стабильный бокс)"]
    BandBottom["PinnedAudioArea slot=bottom"]
    Page --> Editor
    Editor --> BandTop
    Editor --> Row
    Editor --> BandBottom
    Row --> Slot
    Row --> CanvasWrap
    Slot --> Dock
    CanvasWrap --> RF
    RF --> Nodes
    Nodes --> Host
    Host -.->|"transplant"| Dock
    Host -.->|"fallback"| Nodes
```

### 2.2. Классификация монтирования — FACT (код)
- **Обычный DOM-поток**: бэнды, слот, обёртка холста, ноды холста.
- **Через portal**: только вьювер PDF (`createPortal(viewer, portalBox)`
  в `LessonPdfHost`; контейнер стабилен весь жизненный цикл хоста).
- **Скрыты стилями**: обёртка холста в takeover (`display: none`,
  смонтирована); нода PDF когда docked (`display: none` + `aria-hidden`);
  инлайн-якорь (`data-testid="lesson-pdf-inline-target"`) — постоянно
  `display: none` (парковка рантайма, §5); портал-бокс в откреплённом
  состоянии.

## 3. Audio lifecycle — FACT (код)

| Шаг | Реализация |
|---|---|
| Создание | `createAudioBlock()` (`model/adapters.ts`) — БЕЗ ключа `pinned`; блок рождается обычной canvas-нодой строго ниже выбранного (`placeBelowRect`). |
| Представление | `AudioBlockData { assetId: string; title?: string; pinned?: boolean }` (`model/types.ts`, зеркалит backend `block-audio.json`: `assetId` required UUID, `title` ≤255, `pinned` boolean). `PdfBlockData` ключа `pinned` НЕ содержит. |
| Закрепление | `setAudioPinned(id, pinned)` (`model/editorStore.ts`): только AUDIO, идемпотентно, readOnly/unknown/non-AUDIO — no-op; pin пишет `pinned: true`, unpin УДАЛЯЕТ ключ (возврат к形状е до пина); +1 revision (обычный автосейв); снимает id с canvas-селекции (защита от невидимого keyboard-Delete). |
| Меню | `AudioBlockEditor` (`blocks/audio/AudioBlock.tsx`): пункт ⋮ «Закрепить/Открепить аудио»; замена файла сохраняет текущий флаг; readOnly скрывает pin-действия. |
| Выбор слота | `PinnedAudioArea`: спокойные режимы — только `pinned` в `top`, `bottom` пуст; takeover — сплит по индексу относительно expanded PDF (выше → top, ниже → bottom), закреплённые всегда top, stale id → всё top. Ключи — id блоков. |
| Порядок | Порядок бэнда = порядок `document.blocks` (фильтр без сортировки). |
| Плеер | Тот же `AudioBlockEditor`/`SchoolPointAudioPlayer`, что на холсте (MUI-панель, транспорт ±1/±10, rate, `actions`-слот меню; `nodrag nopan` на плеере — drag/пан холста не стартуют). Воспроизведение store не трогает (нет revision/autosave/dirty). |
| Takeover | Холст скрыт; закреплённые сохраняют DOM-identity (переключение панели их не перемонтирует — воспроизведение НЕ прерывается); незакреплённые монтируются свежо на входе и unmount на выходе (разрешённое ограничение). |
| Персистентность | `sanitizeBlock`/`blockForPayload` (`model/adapters.ts`) round-trip'ят только явный `true`; документы без ключа гидратируются как canvas (никогда не автопинятся); shell без `assetId` из payload исключается (как IMAGE). |
| Отсутствующий/stale блок | Неизвестный id игнорируется везде (проекция, селекция, pin — no-op). |

Подтверждённые решения из истории (все сверены с кодом выше):
- Бэнд вне canvas-обёртки и `ReactFlowProvider` (конструкция, не z-index-хаки).
- Закреп может показываться сверху И снизу (слоты), порядок — документ.
- Takeover расширяет бэнд на все AUDIO, документ НЕ мутируется (неявный pin не пишется — покрыто тестом).
- DOM-identity закреплённых сохраняется (стабильные ключи; вставка соседей не перемонтирует).

## 4. PDF state machine — FACT (код)

Флаги `usePdfPanelStore`: `expandedBlockId` (чей блок; сервер — источник),
`dock` (LEFT/RIGHT/TOP, localStorage), `isMaximized`, `isCollapsed`
(взаимоисключающие; сброс при `close()`/`bindLesson`). Селекторы:
`isPdfTakeover() = expanded && maximized && !collapsed`;
`isPdfDocked() = expanded && !collapsed`.

```mermaid
stateDiagram-v2
    [*] --> CLOSED: expandedBlockId = null
    CLOSED --> DOCKED_NORMAL: open(id) [узел/рестор]
    CLOSED --> TAKEOVER: open(id) + setMaximized [тогл узла]
    DOCKED_NORMAL --> TAKEOVER: toggleMaximized
    TAKEOVER --> COLLAPSED_INLINE: collapsePanel()
    DOCKED_NORMAL --> COLLAPSED_INLINE: collapsePanel()
    COLLAPSED_INLINE --> TAKEOVER: expandPanel()
    DOCKED_NORMAL --> CLOSED: close()
    TAKEOVER --> CLOSED: close()
    COLLAPSED_INLINE --> CLOSED: close()
```

| Состояние | PDF виден | Якорь/портал | Стек | Высота layout | Закрытие | Audio |
|---|---|---|---|---|---|---|
| `CLOSED` (id null) | Компактная нода (плейсхолдер + кнопки) | Якорь скрыт, вьювер припаркован невидимо | Обычная нода цепочки | live-замер (48 fallback) | — | Без изменений |
| `COLLAPSED_INLINE` (expanded + collapsed) | Компактная нода в цепочке, плотно под соседями | Якорь скрыт, вьювер припаркован; док НЕ монтируется | Обычная нода 48px/live | live/`COLLAPSED_PDF_HEIGHT` | Тогл ноды → `expandPanel()` (в takeover) | Без изменений |
| `DOCKED_NORMAL` (docked, !maximized) | Панель ~40% (LEFT/RIGHT/TOP — CSS) | Портал в `pdf-panel-target` | Нода скрыта (`display:none` + `aria-hidden`) | `EXPANDED_PDF_HEIGHT`/live | X-тогл дока, тогл ноды | Без изменений |
| `TAKEOVER` (docked + maximized) | Панель 100%, холст `display:none` (смонтирован) | Портал в доке | Нода скрыта | live/700 | X-тогл дока; `collapsePanel()` → collapsed-inline | Бэнды хостят все AUDIO (сплит top/bottom) |

Примечания FACT: термина «expanded-inline» как видимого состояния в коде
НЕТ — expanded+collapsed = compact-нода с припаркованным вьювером
(см. §5). Переходы: тогл ноды (`resolvePdfExpandToggle`: closed→
open+maximized, collapsed→expandPanel, docked→close); кнопки дока
(maximize/takeover/collapse/close). `open()` другого блока заменяет id.
Персистентность: `expandedBlockId` — сервер (`lesson_editor_state`,
one row per (user, lesson), sync-хук `useLessonEditorStateSync`,
last-wins chained PUT); `dock` + visual mode — localStorage
(`schoolpoint:lesson-pdf-panel:{lessonId}`); `close()` сбрасывает оба
флага; `bindLesson` восстанавливает persisted visual mode (maximized /
collapsed возможны сразу после reload), а панель рендерится, лишь когда
сервер вернёт `expandedBlockId` (тогл до гидрации перезаписывает флаги
синхронно).

## 5. Inline-anchor, portal and runtime identity — FACT (код)

- **Якорь** (`lesson-pdf-inline-target` в `LessonPdfHost`): скрытый
  `div` внутри canvas-ноды; `ref` через `setInlineEl`.
- **Портал**: `createPortal(viewer, portalBox)`; `portalBox` создан ОДИН
  раз (`useStablePortalBox`) и живёт весь жизненный цикл хоста.
  Ремаунт `PdfEditorCore` происходит только при смене `containerInfo`,
  поэтому контейнер не меняется — меняется лишь его DOM-родитель
  (`appendChild` между инлайн-якорем и целью дока, pre-paint,
  идемпотентно; доказано `pdfPortalTransplant.test.tsx` на установленной
  сборке React: swap контейнеров → 2 маунта, transplant → 1).
- **Выбор контейнера** (`LessonPdfHost`): `isDocked ?
  (panelTarget ?? inlineEl) : inlineEl`. Якорь постоянно `display:none`:
  closed и collapsed паркуют вьювер невидимо (рантайм жив — страница,
  зум, драфты, история переживают close/open без ремаунта и перекачки);
  в доке — видимый рендер. Скачивание/прокси (`usePdfDocument`,
  `key={block.id:assetId}` на свежую сборку при replace) от портала не
  зависят.
- **Почему закрытый PDF не раздувается**: вьювер существует только в
  скрытом контейнере; нода измеряется по плейсхолдеру + кнопкам
  (совпадает с математикой §6). HIST: раньше закрытый PDF рисовал весь
  редактор инлайн (замер 3152px, перекрывал соседей) — исправлено
  парковкой (фаза 8).
- **Удаление и панель**: `deletePdfBlock` (`blocks/pdf/pdfBlockCommands.ts`)
  делегирует `deleteBlock`; guard — в самом `deleteBlock`
  (`model/editorStore.ts`, single choke point для кнопок нод, клавиатуры
  и команд): удаление раскрытого блока закрывает панель
  (`expandedBlockId === id` → `close()`), иначе no-op. Док дополнительно
  самозакрывается при пропавшем блоке (только когда смонтирован).
  Удаление НЕ чистит assets (платформенная норма, как IMAGE/AUDIO/FILE).

## 6. Vertical layout and geometry — FACT (код)

- **Канонические позиции**: `block.position {x, y}` (flow-единицы,
  персистятся в документе); массив `document.blocks` — порядок.
- **Цепочка**: `alignBlocksVertically(blocks, expandedBlockId, measured)`
  (`model/blockLayout.ts`) — одна левая колонка `x = 0` от `y = 0`,
  шаг `prevHeight + STACK_GAP (16)`, порядок массива не меняется;
  pinned-AUDIO пропускаются без места в цепочке (тот же референс).
- **Высоты**: `heightOf` = live-замер (`measured` finite > 0) иначе
  fallback: expanded PDF → `EXPANDED_PDF_HEIGHT`/live; нераскрытый PDF —
  `live ?? COLLAPSED_PDF_HEIGHT (48)`; AUDIO — `live ?? AUDIO_STACK_HEIGHT (64)`;
  остальные — live иначе `defaultBlockSizeForType`. Новые вставки —
  `placeBelowRect`/`findFree*Placement` (live → overlay → floor).
- **Pinned-AUDIO исключён из canvas-геометрии**: проекция
  (`isPinnedAudioBlock`, `canvasAdapter.ts`), селекция/Cmd+A
  (`canvasSelectableBlockIds`), якоря (`findAnchorBlock`),
  выравнивание (`alignBlocksVertically`) — везде пропуск.
- **Коррекция**: чистая `computeVerticalStackCorrections(blocks,
  expandedId, measured)` — реплей цепочки, возврат только отличающихся
  `{id, x, y}` (пусто = no-op, безопасно звать всегда).
- **Settle-poll**: эффект toggle-рестака (`CanvasViewport`) делает
  sync-проход + bounded `createSettlePoll` (по умолчанию ≤10 кадров,
  инжектируемый шедулер, cancel при смене урока/unmount/replay):
  продолжает, пока дифф не пуст ИЛИ есть неизмеренные блоки цепочки
  (оверлейные ручные размеры считаются settled). Закрывает гонку
  «замеры после paint»: одиночный rAF её проигрывал (HIST, фаза 9).
- **Историческая проблема и статус**: floors (64/48) vs live (126/103,
  замерено Chromium на уроке 734: боксы `0..126 / 80..183 / 142..268`,
  перекрытия 46/41) — исправлено связкой live-wins + settle-poll;
  одиночный rAF — заменён poll. Маунт по дизайну НЕ пересобирает
  (защита свободных раскладок) — heal срабатывает на следующем тогле.

## 7. Browser layout and clipping — FACT (код) + HIST-замеры

DOM/flex-контракты (критичные свойства):
- Бэнды: `flex: 0 0 auto`, `width: 100%`, `position: relative`,
  `zIndex: 10`, `flexDirection: column`, `gap: 0.5`, `maxHeight: 288`,
  `overflowY: auto`, `overflowX: hidden`; top — `borderBottom`, bottom —
  `borderTop`. (HIST-замеры: `flexDirection: column`, `overflowY: auto`,
  `maxHeight: 288px` подтверждены computed-style в jsdom.)
- Content-row: `flex: 1`, `minHeight: 0`; слот NORMAL `0 1 40%`,
  takeover `1 1 100%`; обёртка холста `flex: 1` (takeover `display:none`).
- Ноды: PDF compact = плейсхолдер + кнопки; скрытая нода —
  `display: none` + `aria-hidden`; селекция — outline 2px + offset 2px
  (audio) / 2px solid primary (pdf, offset 2).
- React Flow: pane-трансформ (`translate + scale`; измерено `scale(1.5)`),
  размеры нод — `offsetWidth/Height` (flow-единицы, зум-независимы);
  `NodeResizeControl` требует `ReactFlowProvider` (тесты оборачивают).
- Overlays: exercise `InteractivePdfOverlayLayer` — только для
  question-reference карточек, Audio-пин не затрагивает.

Разделение: DOM-геометрия (offset/bounding) ≠ flow-координаты (позиции
документа) ≠ визуал (screen px = flow × zoom + pan). Перекрытие
доказывается только замером боксов, не структурой flex (HIST: 69/62px
screen-перекрытия при zoom 1.5). Кольцо селекции (2+2px при зазоре 16)
перекрытием НЕ является — проверяется деселектом.

## 8. Historical investigation and decisions

Легенда: FACT — подтверждено кодом/замером тогда; USER — решение
пользователя; OPEN — осталось открытым. Числа тестов — исторические,
на момент фаз, НЕ текущий прогон.

| Фаза | Симптом / требование | Причина | Решение | Изменения | Проверка (HIST) | Статус |
|---|---|---|---|---|---|---|
| 1. Takeover и стек | Плееры пропадают в fullscreen PDF | Бэнд уже вне takeover-обёртки (конструкция) | USER: только панель урока, без exercise-Dialog | `data-testid="lesson-canvas"`, `PinnedAudioTakeover.test.tsx` (3) | 3/3, соседи 44/44; tsc/eslint чисто | Закрыта; scope Dialog — отклонён |
| 2. Универсальный стек | `pinned` для PDF/других | Только AUDIO (схема/стор/проекция); PDF-пин убил бы портал | USER: audio-only, зона сверху | Без кода (порядок уже = порядку документа) | Аудит схем/типов/стора | Закрыта; universal — отклонён |
| 3. Отказ от бэнда | Рендерить закрепы в потоке на месте индекса | Потока нет (spatial canvas); бэнд уже в порядке документа; конфликт с Задачей 1 | USER: бэнд оставить | Без кода; бэклог: canvas-chain + compact+drag-lock | Ядро suites 36/36 | Закрыта |
| 4. Audio при takeover | Плеер (незакреплённый) исчезал в fullscreen (урок 734: флага не было — факт БД) | Canvas-нода скрыта takeover, бэнд пуст по контракту | USER: вариант B — все аудио в takeover | `isPdfTakeover()`, takeover-деривация, `data-band-audio`/`data-pinned-audio`; без мутаций документа; pinned keeps DOM-identity | 50/50; tsc/eslint чисто | Закрыта |
| 5. Collapsed strip | Стрип сверху, аудио ниже; требование — стрип после аудио | Strip-on-top был дизайном (`order: 0`); аудио незакреплено | USER: стрип вниз | Bottom-dock (`order: 2`) | 52/52; подтверждено пользователем | Закрыта, затем заменена фазой 6 |
| 6. Collapsed-inline | Разрыв до низа вьюпорта | Стрип — хром вне холста; collapsed уже инлайн везде, кроме стрипа | USER: collapsed-inline (оверлей отвергнут) | `isPdfDocked()`; хост/нода/тогл по docked; слот только при docked; delete-guard; drag-lock lift; чистка дока | 87/87; `lesson-pdf.md` переписан | Закрыта |
| 7. Split-band | Нижний плеер прыгал наверх через PDF ([audio, PDF, audio], разные файлы) | Одиночная верхняя лента ломала порядок | Уточнение B: сплит по индексу vs PDF | Слоты top/bottom; pinned всегда top; stale → всё top | Takeover 14/14; всего 93/93 | Закрыта |
| 8. Closed PDF | Перекрытия на тысячи px (замер 3152px) | Хост порталил вьювер в видимый инлайн всегда, кроме дока | USER: closed = компакт | Якорь постоянно скрыт (парковка, рантайм цел) | Новый `LessonPdfHostClosed` 3/3; всего 101/101 | Закрыта |
| 9. Floors vs live + settle | Перекрытия 46/41 (боксы `0..126/80..183/142..268`); одиночный rAF проигрывал гонку | Позиции из floors; `heightOf` игнорировал live нераскрытых; heal не повторялся | Heal: live-wins + `computeVerticalStackCorrections` + bounded poll (≤10, cancel-safe) | Хелпер + эффект + `createSettlePoll`; heal-тест с числами 734 (`→142`, `→261`) | Poll 4/4; affected зелёные кроме 3 известных pre-existing | Закрыта; нужен 1 reload + 1 тогл у пользователя |

Что было предположением (не фактом): backend-staleness схемы `pinned`
(сильный инференс по mtime/static-init, живьём не зондирован — отказался
от JWT-профиля и записи в чужой урок); HMR-staleness вкладки (инференс
по противоречивым скриншотам). Что открыто: см. §11.

## 9. Regression risks and invariants

1. **Закреплённое аудио держит положение vs PDF.** Точки: фильтр слотов
   (`PinnedAudioArea`), `isPdfDocked/Takeover`. Тесты: `PinnedAudioTakeover`
   (порядок, pin-wins, stale-fallback).
2. **Takeover не прячет положенное аудио.** Точки: слоты вне обёртки
   холста; сплит top/bottom. Тесты: takeover-набор (видимость обоих
   слотов, canvas `display:none`).
3. **Takeover не мутирует документ.** Точка: чистая деривация, неявный
   pin запрещён. Тест: assert отсутствия ключа после тоглов.
4. **Перенос inline↔portal не роняет плеер/воспроизведение.**
   Точки: стабильный бокс, ключи бэнда. Тесты: DOM-identity закреплённых;
   transplant-съюта.
5. **Закрытый PDF компактен.** Точки: скрытый якорь, плейсхолдер.
   Тесты: `LessonPdfHostClosed` (парковка closed/collapsed/fallback).
6. **Layout-высота согласуется с DOM.** Точки: `live ?? fallback`,
   settle-poll. Тесты: heal-набор с живыми числами; `pushDownProjection`.
7. **Коррекция покрывает всю цепочку.** Точка: `computeVerticalStackCorrections`
   (все блоки, пропуск только pinned-AUDIO). Тесты: пустой дифф, игнор
   pinned, expanded-id.
8. **Повторные замеры конечны и отменяемы.** Точка: `createSettlePoll`
   (cap, cancel, injectable scheduler). Тесты: стоп/кап/отмена/ноль.
9. **Удаление PDF чистит панель всеми путями.** Точка: guard в
   `deleteBlock` (choke point) + самозакрытие дока. Тесты:
   `pdfBlockCommands` (команда + raw-delete).
10. **Совместимость данных и схем.** Точки: `block-audio.json`
    (pinned опционален), round-trip только явного `true`, legacy без
    ключа → canvas. Тесты: `audioPinned` (санитизация/пейлоад/дубли).

## 10. Tests and verification

Реальные файлы (рабочая копия; счётчики `it` — grep, НЕ запуски в рамках
этой задачи):
- `components/PinnedAudioTakeover.test.tsx` — 14 (takeover/сплит/
  collapsed/stale/раунд-трипы; моки CanvasViewport/PdfPanelDock/плеера).
- `components/PinnedAudioArea.test.tsx` — 8 (порядок, pin/unpin,
  rename/replace, readOnly).
- `components/PdfNodeCollapsed.test.tsx` — 3 (нейтраль/docked-hidden/
  collapsed-видим; `ReactFlowProvider` для хэндлов).
- `blocks/pdf/pdfBlockCommands.test.ts` — 6 (тогл 3-state, delete-guard
  incl. choke point).
- `blocks/pdf/LessonPdfHostClosed.test.ts` — 3 (парковка
  closed/collapsed/fallback; стабы PdfEditorCore/usePdfDocument).
- `blocks/audio/audioPinned.test.ts` — предикат, селекция, проекция,
  round-trip, дубли, legacy.
- `model/pdfPanelStore.test.ts` — флаги, персистентность режимов.
- `blocks/pdf/pdfPortalTransplant.test.tsx` — механика бокса
  (swap→remount, transplant→сохранение).
- `components/pushDownProjection.test.ts` — drag-lock expanded.
- `model/blockLayout.test.ts` — цепочка, heal-diff, poll, якоря
  (известный pre-existing провал `ignores malformed payloads`).
- `model/blockPlacement.test.ts` — вставки (известные pre-existing
  провалы insert-gap ×2).
- `model/editorStore.test.ts` — стор (известные pre-existing провалы
  guard-лога/счётчика revision; A/B-доказано чужие).
- `blocks/pdf/pdfUploadFlow.test.tsx`, `pdfToolFlow.test.ts` —
  загрузка/проекция PDF.

Границы: исторические числа прогонов — только метки фаз (§8); в этой
задаче НЕ запускались тесты/сборка/typecheck/ESLint/Playwright.
Ручные браузерные проверки истории: полноэкран с плеером над панелью;
collapsed без стрипа; замеры боксов/оверлеев через временные
Playwright-зонды (удалены после прогонов); скриншоты пользователя.

## 11. Current state and known issues

1. **Закрепление незакоммичено.** Подтверждено: `git status` показывает
   `M block-audio.json`, `M LessonPdfHost/editorStore/pdfPanelStore`,
   `?? PinnedAudioArea.tsx` (+ смежные). Влияние: feature живёт только
   в рабочей копии. Шаг: коммит/ревью отдельным изменением.
2. **`pinned` в backend-схеме.** Подтверждено: `block-audio.json:14`
   в дереве; `block-pdf.json` без `pinned` (audio-only контракт цел).
   Контракт-тесты (`DocumentSchemaContractTest`, pinned-кейсы) — в дереве.
3. **Stale backend отклонит `pinned`.** Наблюдение 10.10 (HIST): процесс
   стартовал 08:33, схема пополнилась 18:26, static-init без рестарта —
   вероятно 400 на save с `pinned`. НЕ перепроверено здесь (требует
   живого PUT). Шаг: рестарт backend перед первым использованием пина.
4. **Owner-guard урока 734.** Наблюдение (HIST): admin получил 403
   (`LessonAccessGuard`: только создатель, user 3); пароль
   контент-менеджера в репо не найден. Для headless-проверок чужих
   уроков нужен владелец. Не устранено.
5. **Нет закрытия в 1 клик из collapsed-inline.** Верно для текущего
   кода (тогл ноды → expand; закрыть — через X в maximized).
   Если понадобится — отдельная UX-задача.
6. **Дубли аудио с одинаковым названием.** Верно как данные (одна
   запись, загруженная дважды; ключи — id блоков, титулы не
   трогать). Не баг.
7. **Чужие регрессии.** Актуальны частично: insert-gap ×2 и
   malformed-payload (A/B-доказаны чужими); tsc-дрейф (`drawings`,
   `BlockChildNode`, callout/canvasTool) и backend JDT-шум — вне scope,
   не трогать без отдельной задачи.

## 12. Agent workflow

1. Прочитай корневой `AGENTS.md` и `SKILL.md`
   (`.opencode/skills/context-first-development/SKILL.md`).
2. Прочитай этот документ + `lesson-editor.md` + `lesson-pdf.md`.
3. Найди точки входа в ТЕКУЩЕМ коде (раздел и таблица §2–§6).
4. Сверь контракт с кодом — при расхождении прав код (документ устарел),
   расхождение зафиксируй.
5. Проследи данные store → проекция → DOM и обратно (UI → store).
6. Разделяй: сохранённая геометрия (позиции документа) / live-замеры
   (`measured`, оверлей) / визуал (screen px = flow × zoom + pan).
7. Воспроизведи сценарий (Chromium + dev-стенд) ДО правки; скрины/замеры —
   доказательства, не иллюстрации.
8. Найди первопричину (цепочка «почему», а не симптом).
9. Меняй минимальный участок; не расширяй скоуп молча (Scope Lock).
10. Обнови этот документ и/или `lesson-editor.md`/`lesson-pdf.md` при
    смене контрактов; тесты — вместе с кодом.
11. В отчёте различай: реализовано / протестировано / проверено вручную /
    не проверено / заблокировано. «Всё работает» — только после проверки.

Особое правило: история (§8) и любые отчёты — НЕ замена чтению кода.
Код — истина; предположения запрещены в отчётах о поведении.

## 13. Change log

- **Создание** (текущая задача): `docs/ai/pinned-audio-pdf-panel.md` —
  консолидация фаз 1–9 (pinned bands top/bottom, PDF state machine
  closed/collapsed-inline/docked/takeover, transplant, вертикальная
  геометрия + settle-poll, инварианты, тесты, открытые вопросы).
- Дополняет (не заменяет): `docs/ai/lesson-editor.md` (AUDIO, Dynamic
  Flow), `docs/ai/lesson-pdf.md` (глубокий референс PDF), `docs/ai/SESSION.md`
  (журнал сессий — первичная история), `docs/ai/frontend.md` (плеер).
- Индексы: строки добавлены в `docs/ai/README.md` и таблицу
  Documentation Reference в `AGENTS.md`.
