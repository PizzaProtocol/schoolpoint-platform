# RFC: Lesson Document — versioned structured lesson content

- **Статус:** Approved (v3)
- **Дата:** 2026-08-08
- **Область:** backend (`education` bounded context), минимальный media-модуль
- **Связанные документы:** `docs/architecture/migration-plan.md`, `docs/architecture/flyway-architecture.md`, `docs/DATABASE_MODEL.md`

## 1. Проблема

Урок (`lesson`) сегодня — это только метаданные: `code, title, description (TEXT),
estimated_minutes, sort_order, current_version, published_version, snapshot_id`.
Содержимого нет вообще. Планируемые редакторы (Tiptap, MathLive, Excalidraw) не
должны диктовать модель данных бэкенда.

## 2. Целевая архитектура

```
Lesson (метаданные + lifecycle)
   │
   └── LessonDocument (версионированный документ)
         ├── document_version      — версия содержимого
         ├── lock_version          — optimistic locking (JPA @Version)
         ├── schema_version        — версия формата документа
         ├── status                — DRAFT | PUBLISHED (состояние снапшота)
         └── content JSONB         — SchoolPoint Document AST
               └── blocks[]        — типизированные блоки
                     └── BlockDefinition { type, schemaVersion, enabled, publishable, meaningful, validator }
```

### Ключевые решения (R1–R5)

| ID | Решение |
|---|---|
| R1 | Отдельная таблица `lesson_document`; deprecated CMF (`draft`/`content_snapshot`) не используется |
| R2 | Минимальный media-модуль в этой итерации: `media_asset` + локальный storage (абстракция `MediaStorage`) |
| R3 | Canonical-контракт — editor-независимый SchoolPoint Text AST; HTML отсутствует в persistence; Markdown — только import/export в будущем |
| R4 | Два уровня валидации: save draft → structural; publish → structural + business («≥1 meaningful блок»). Пустой Draft разрешён, пустой Published запрещён |
| R5 | V1 блоки: TEXT, HEADING, QUOTE, CALLOUT, DIVIDER, MATH, YOUTUBE, IMAGE, FILE (+inline link). EXCALIDRAW, CALCULATOR — registered/disabled |

### Archive invariant

- `published_version != NULL` означает «существует опубликованный snapshot» (строка сохраняется при архивировании).
- `lesson.status == ARCHIVED` блокирует student-facing rendering и операции edit/publish.
- `restore`: если published snapshot существует → `PUBLISHED`, иначе → `DRAFT`.

### Concurrency

- Draft = одна mutable-строка на урок (partial unique index `uq_lesson_document_active_draft`).
- Save = `UPDATE` строки; `lock_version` инкрементируется через `@Version`.
- Клиент передаёт `expectedDocumentVersion`; несовпадение (или `ObjectOptimisticLockingFailureException`)
  → `409 CONFLICT`.
- Publish = внутри одной транзакции `SELECT ... FOR UPDATE` на lesson, копия draft →
  новая immutable PUBLISHED-строка, `lesson.published_version`/`snapshot_id` обновляются.
- PUBLISHED-строки immutable: нет UPDATE/DELETE-пути (только при удалении урока soft-delete).
- Повторный publish без изменений → `BusinessException` (как у `Topic.publish`).

### Ownership статусов

| Поле | Семантика |
|---|---|
| `lesson.status` | lifecycle агрегата: DRAFT / PUBLISHED / ARCHIVED |
| `lesson_document.status` | состояние конкретного снапшота: DRAFT / PUBLISHED |

Допустимо: `Lesson=DRAFT` + `v7 PUBLISHED`, `v8 DRAFT`.

## 3. Контракт документа (AST)

```jsonc
{
  "schemaVersion": 1,
  "blocks": [
    {
      "id": "uuid",
      "type": "heading",
      "version": 1,
      "data": { "level": 2,
                "children": [ { "type": "text", "text": "Сложение чисел" } ] }
    },
    {
      "id": "uuid",
      "type": "text",
      "version": 1,
      "data": { "children": [
        { "type": "text", "text": "изучим " },
        { "type": "text", "text": "сложение", "marks": ["bold"] }
      ] }
    },
    { "id": "uuid", "type": "math", "version": 1, "data": { "latex": "\\sqrt{x^2+1}" } },
    { "id": "uuid", "type": "youtube", "version": 1, "data": { "videoId": "dQw", "startAt": 0 } },
    { "id": "uuid", "type": "image", "version": 1, "data": { "assetId": "uuid", "alt": "", "caption": "" } }
  ]
}
```

### Text AST v1

- Nodes: `paragraph`, `text`, inline `link { url, children }`.
- Marks: `bold`, `italic`, `underline`, `strikethrough`, `inlineCode`.
- HTML-полей в persistence нет вообще; текстовые значения — plain text, escaping на render-слое.
  (Наличие `<...>` в тексте — допустимо, это обычный текст; XSS закрывается рендером.)
- URL policy: только `http`/`https`; `javascript:`, `data:`, `vbscript:` — reject.

### JSON Schema + Java-валидаторы

- **JSON Schema** (classpath `document-schema/*.json`): structure, required, types, enum, длина, nesting, unknown properties.
- **Java-валидаторы** (`BlockRegistry`): URL-scheme, YouTube parse, лимиты, asset-типы, meaningful-content, security-политики.

### BlockDefinition

```java
record BlockDefinition(BlockType type, int schemaVersion, boolean enabled,
                       boolean publishable, boolean meaningful, BlockValidator validator)
```

| Type | enabled | publishable | meaningful |
|---|---|---|---|
| TEXT, HEADING, QUOTE, CALLOUT, LINK(inline) | ✓ | ✓ | ✓ (по содержимому) |
| DIVIDER | ✓ | ✓ | ✗ |
| MATH, YOUTUBE, IMAGE, FILE | ✓ | ✓ | ✓ |
| EXCALIDRAW, CALCULATOR | registered / disabled | — | — |

## 4. Лимиты (v1)

- документ ≤ 512 KB (serialized JSONB), blocks ≤ 128
- text-node ≤ 10 000 chars, nesting ≤ 10, heading level 1–6
- link url ≤ 2048 (scheme http/https)
- latex ≤ 4 000 chars
- youtube startAt 0–86 400; videoId — parse-функция (`watch?v=`, `youtu.be/`, `shorts/`)
- media: image ≤ 10 MB, file ≤ 50 MB, video ≤ 100 MB; extension + magic-bytes allowlist

## 5. API (v1)

```
GET  /api/v1/lessons/{lessonId}/document    → { lessonId, draft: { documentVersion,
                                               lockVersion, schemaVersion, content } | null, publishedVersion }
PUT  /api/v1/lessons/{lessonId}/document    body: { expectedDocumentVersion, content }   → 409
POST /api/v1/lessons/{lessonId}/publish     (structural + meaningful validation)
POST /api/v1/lessons/{lessonId}/unpublish   (published-строка остаётся)
POST /api/v1/lessons/{lessonId}/archive
POST /api/v1/lessons/{lessonId}/restore
POST /api/v1/lessons/{lessonId}/assets      (multipart; LESSON_EDIT)
GET  /api/v1/assets/{assetId}/download      (private; auth: LESSON_VIEW на lesson_id)
```

Permissions: `LESSON_VIEW/CREATE/EDIT/DELETE/PUBLISH/ARCHIVE/RESTORE` (существуют).

## 6. Безопасность

- Upload: auth → permission → размер → extension allowlist → magic-bytes (Content-Type от браузера не доверяем) → storage_key = server UUID → sha256 → private download.
- Authorization на asset: по `lesson_id` (не `created_by`; последний — только метаданные).
- Неизвестный block type / schemaVersion → reject. Payload-лимиты на всех уровнях.

## 7. Исключено из scope (эта итерация)

Tiptap/Excalidraw/MathLive-адаптеры, Yjs/collaboration, revision history/rollback UI,
Excalidraw-валидатор, calculator engine, AUDIO, CDN/transcoding, AI, комментарии.

## 8. Миграции

- `V139__create_lesson_document.sql`
- `V140__add_lesson_lifecycle.sql` (lesson.status + аудированный backfill)
- `V141__create_media_asset.sql`

## 9. Порядок реализации

1. RFC (этот документ)
2. V139/V140 + entities
3. Document Schema + Block Registry
4. Structural validation
5. Draft API + optimistic locking (409)
6. Assets (V141 + MediaStorage)
7. Publish/Unpublish + lifecycle + audit
8. Security + integration tests
9. REST-контракт (docs)
10. Frontend Lesson Editor (отдельная фаза)
