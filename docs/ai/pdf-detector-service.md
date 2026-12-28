# PDF Detector Service — Архитектура для AI-агентов

Микросервис на базе **Python (FastAPI, PyMuPDF/fitz, OpenCV)**, предназначенный для автоматического
обнаружения полей ввода (`TEXT`, `CHECKBOX`, `DOTTED`, `UNDERSCORE`) в PDF-документах
(цифровых, сканах и смешанных).

> Каноническое место этой документации — `docs/ai/pdf-detector-service.md`.
> Краткий README сервиса (`pdf-detector-service/README.md`) ссылается сюда.
> Исходный код — всегда авторитетнее этого документа.

## Current Implementation

### 1. Архитектура и основные модули (`pdf-detector-service/app/`)

| Модуль | Роль |
|--------|------|
| `app/services/detector_service.py` | Главный оркестратор (`DetectorService`). Запуск всех детекторов, слияние кандидатов (`app/services/candidate_fusion.py` → `fuse_candidates`), дедупликация (`_deduplicate_fields`), финальная постобработка и `logical_grouping`. |
| `app/detectors/checkbox_detector.py` | Детектор чекбоксов (векторный + растровый через OpenCV). |
| `app/detectors/scan/` | Скан-ориентированный пайплайн (`ScanAwarePdfDetector` в `pipeline.py`). Классификация страниц (`classification.py`: `RASTER`, `MIXED`, `DIGITAL`), предобработка (`preprocessing.py`), OCR-контекст (`ocr_context.py`) и детекция растровых линий (`lines.py`). |
| `app/detectors/text/` | Текстовые детекторы: `UnderscoreBlankDetector` (`underscore_detector.py`, поиск `___` и точек через `rawdict` символов) и `TextContextDetector` (`text_context_detector.py`). |
| `app/detectors/visual/` | Визуальные детекторы: OpenCV-адаптер (`opencv_adapter.py`), `DottedBlankDetector` (`dotted_detector.py` + `dotted_classifier.py`), векторный детектор PDF (`pdf_vector_detector.py`, `structural_detector.py`). |

Смежные модули: `app/services/logical_grouping.py` (группировка строк),
`app/detector/config.py` (пороги, включая `logical_grouping_*`), `app/api/detect.py` (HTTP-слой),
`app/schemas/detection.py` (контракт ответа, совместимый с `PdfFormFillLayer`).

### 2. Ключевые архитектурные защиты и паттерны

#### А. Защита от ложных чекбоксов на цифровых страницах (`DIGITAL`)

**Проблема:** растровый поиск OpenCV на цифровых страницах с векторным текстом ошибочно
принимал внутренние полости букв (`o`, `u`, `a`, `O`, `S`) за `CHECKBOX`.

**Решение (Digital Page Override + Kill-Switch)** в `app/services/detector_service.py`:

1. *Гейт `_raster_allowed_pages`:* если страница содержит нативный текст
   (`page.get_text("text")`), она принудительно классифицируется как `DIGITAL`,
   и растровый путь для чекбоксов на ней строго запрещен (даже при наличии фоновых картинок).
2. *Финальный Kill-Switch:* перед возвратом результата метод `detect_all` запускает
   независимый `_kill_switch_native_words()`. Если поле помечено как `CHECKBOX` на странице
   с нативным текстом и при этом имеет микро-размер (`< 12pt`) либо пересекает bbox
   реального слова, оно **безусловно удаляется** из выдачи.

См. также `app/detectors/scan/checkbox.py` (текстовый guard чекбоксов, срабатывает и на `MIXED`)
и `app/detectors/scan/classification.py` (`PageKind.DIGITAL/RASTER/MIXED`).

#### Б. Детекция линий на сканах (`Scan Recall`)

* Для страниц без нативного текста (сканы) работает скан-пайплайн (`app/detectors/scan/lines.py`).
* Использует `cv2.adaptiveThreshold` (порог чувствительности настроен на удержание блеклых
  серых линий вплоть до значения 225) и горизонтальное морфологическое ядро для объединения
  фрагментов рукописных линий (`Advice: _____`).
* Координаты найденных линий маппятся в стандартную систему координат PDF
  (начало координат в левом нижнем углу).
* `ScanAwarePdfDetector` (`app/detectors/scan/pipeline.py`) пропускает в скан-путь только
  страницы `RASTER`/`MIXED` при наличии embedded-image evidence; страницы без изображений —
  всегда `DIGITAL` (существующий пайплайн не затрагивается).

### 3. Правила работы с геометрией и дедупликацией

1. **Приоритеты источников (`_SOURCE_PRIORITY` в `app/services/detector_service.py`):**
   `ACROFORM` (0) > `UNDERSCORE` (1) > `OPENCV` (2) > `DOTTED` (3) > `VECTOR` (4) >
   `TEXT_CONTEXT` (5) > `OCR` (6) > `CHECKBOX` (7) > `LINEBLANK` (99).
   `LINEBLANK` (скан-растр) имеет минимальный приоритет: добавляет recall на сканах,
   но никогда не вытесняет кандидата цифрового/векторного пайплайна.
2. **Нормализация высоты линий:** для всех текстовых полей ввода и линий
   (`HORIZONTAL_LINE`, `INLINE_BLANK`, `VECTOR_LINE` и др.) высота принудительно фиксируется
   на стандарте `STANDARD_INPUT_HEIGHT = 15.0` pt, при этом базовая линия (`y`) остается
   неизменной для сохранения правильного позиционирования относительно текста.
   См. `detector_service.py`, `app/api/detect.py`, `app/api/pdf.py`.
3. **Изоляция Checkbox:** поля типа `CHECKBOX` не участвуют в логической группировке строк
   (`logical_grouping`, `_is_same_logical_field` всегда возвращает `False` для `CHECKBOX`)
   и дедуплицируются только внутри своего типа по специальному порогу IoU
   (см. `_deduplicate_fields`).

### 4. Разработка и тестирование

**Запуск сервиса локально:**

```bash
cd pdf-detector-service
uv sync
uv run uvicorn app.main:app --reload --port 8000
```

**API:**

```
POST /api/detect-fields          # unified PDF + raster image
POST /api/pdf/detect-fields      # legacy PDF-only endpoint
POST /api/detect-text            # text layer
Content-Type: multipart/form-data
Body: file=<PDF|image>
```

Возвращает поля, совместимые со SchoolPoint `PdfFormFillLayer`.

**CORS и аутентификация:**

- `CORS_ALLOWED_ORIGINS` — список разрешённых origin через запятую
  (по умолчанию `http://localhost:3000`); origin эхом возвращается с `Vary: Origin`.
- `CORS_ALLOW_CREDENTIALS` — по умолчанию `false`; комбинация с `*` отклоняется.
- `CORS_MAX_AGE` — по умолчанию `600` секунд.
- `DETECTOR_API_KEY` — опциональный ключ (`X-API-Key`) для прямых вызовов.
  `OPTIONS` preflight всегда обрабатывается CORS-middleware без ключа; `POST`
  без/с неверным ключом возвращает `401` с CORS-заголовками. Если ключ не задан,
  аутентификация делегируется reverse-proxy/API-gateway (браузерный клиент
  `X-API-Key` не отправляет).

**Запуск юнит- и интеграционных тестов:**

```bash
cd pdf-detector-service
uv run pytest tests/ -v
```

**Ключевые тест-сьюты:**

| Сьют | Что проверяет |
|------|---------------|
| `tests/unit/test_checkbox_digital_gate.py` | Блокировка растровых чекбоксов на цифровых страницах. |
| `tests/unit/test_scan_classification.py` | Классификация `DIGITAL/RASTER/MIXED`. |
| `tests/unit/test_scan_checkbox_guards.py` | Текстовые guard'ы скан-чекбоксов. |
| `tests/unit/test_deduplication.py`, `test_candidate_fusion.py` | Дедупликация и слияние кандидатов. |
| `tests/integration/test_final_gates.py` | Интеграционные тесты kill-switch и скан-пайплайна. |
| `tests/integration/test_scan_aware_detection.py` | Сквозной скан-пайплайн. |

## Historical Decisions

* Скан-пайплайн добавлен как аддитивный recall-слой (Phase 10): `LINEBLANK` с приоритетом 99,
  чтобы не вытеснять существующие детекторы (см. комментарий в `_SOURCE_PRIORITY`).
* Растровый путь чекбоксов запрещен на страницах с нативным текстом после серии
  ложных срабатываний на полостях букв.
* Высота текстовых полей стандартизирована на `15.0` pt для стабильности геометрии
  на бэкенде/фронтенде (`logical_grouping`, `candidate_fusion`, `apply_geometric_clipping`).

## Known Issues

* Пустые/ambiguous страницы фолбэчатся в `DIGITAL` по дизайну (`classification.py`) —
  это консервативное поведение, а не баг.
* `MIXED` требует и значимого нативного текста, и крупного embedded-изображения
  (`MIXED_MIN_IMAGE_RATIO = 0.45`); пограничные случаи уходят в `DIGITAL`.

## Needs Verification

* Точное значение порога `adaptiveThreshold` (225) и микро-размера kill-switch (`< 12pt`) —
  сверять с текущей реализацией `lines.py` / `detector_service.py` перед изменением.
* Полный список поддерживаемых типов полей ответа — сверять с `app/schemas/detection.py`.
