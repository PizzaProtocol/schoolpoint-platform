# Media Storage — Canonical Layout (Phase 5.1)

Каноническая архитектура физического хранения `MediaAsset`.
Источник решения: Phase 5.0.2 Audit Report.

## Canonical model

```text
MediaAsset
    ↓
storageKey = opaque UUID (media_asset.storage_key, публичный assetUuid)
    ↓
MediaStorage (единственная абстракция; domain-код знает только storageKey)
    ↓
physical object
```

## Local filesystem (`LocalFileStorage`)

Новые uploads:

```text
<root>/assets/{shard}/{storageKey}
```

- `root` — `schoolpoint.media.storage-path` (default `./data/media`, env `MEDIA_STORAGE_PATH`).
- `shard` — первые 2 символа ключа (для серверных UUID — hex, lowercase).
  Технический шардинг против деградации листинга; второй уровень (`ab/cd/`)
  может быть добавлен позже без изменения публичного API.
- Physical filename = `storageKey` без изменений: без extension, без путей.
- Parent-директории (`assets/{shard}`) создаются при записи.

## Legacy

```text
<root>/{storageKey}
```

Плоский формат до Phase 5.1. Не мигрируется автоматически.
Чтение (`open`/`exists`/`delete`) поддерживает legacy через fallback:
сначала canonical path, затем legacy. Приоритет — canonical.
Двойной записи и автокопирования при чтении нет.

## Explicitly forbidden в canonical layout

```text
users/{userId}
lessons/{lessonId}
exercises/{exerciseId}
audio/ images/ files/ video/ pdf/
```

как части физического пути. Причина: `MediaAsset` не имеет универсального
User Owner (`lesson_id` nullable; Exercise ссылается со своей стороны; один
asset — много references; `created_by` — audit, не ownership). Один physical
object обслуживает все контексты без копирования.

## Architectural principle

> Physical storage layout must not encode domain ownership or authorization.

- `AssetType` (IMAGE/AUDIO/FILE/VIDEO; PDF хранится как FILE) живёт в БД
  (`media_asset.asset_type`) и влияет на upload/link-валидацию, а не на путь.
- MIME/extension/оригинальное имя — тоже только БД; Content-Type при отдаче
  берётся из записи актива.
- Авторизация — на application/domain-уровне до обращения к storage.
  Разделение директорий механизмом авторизации не является.
- Path traversal: `storageKey` — untrusted input на storage boundary;
  `root.resolve(key).normalize()` + проверка внутри root — для обоих layout.

## Lifecycle (зафиксировано, не реализовано здесь)

```text
delete reference ≠ delete MediaAsset ≠ delete physical file
```

Удаление строк `media_asset` и физических файлов production-кодом сейчас
практически не выполняется (orphan accumulation — отдельная будущая задача:
soft-delete + grace period + GC с проверкой references). `MediaStorage.delete`
обязан учитывать оба layout.

## Lifecycle (Phase 5.4)

MediaAsset row, physical file и domain references имеют независимый lifecycle.
Production delete-flow до Phase 5.4 отсутствовал; orphan rows/files
накапливались.

### Состояния

```text
active (orphaned_at = NULL)
  → orphan candidate (orphaned_at = instant обнаружения без references)
  → final cleanup (hard-delete row) — только после повторной проверки
```

`is_deleted = true` сохраняет смысл lifecycle deletion / inactive asset и
как промежуточный grace-маркер НЕ используется. Помеченная `orphaned_at`
строка остаётся полностью активной (читаема, стримится, линкуется).

### Reference rule

Asset с хотя бы одной ссылкой — не orphan и не удаляется. Учитываются:
Lesson draft + все published snapshots (immutable, удерживают бессрочно),
Exercise documents (включая restorable parents). Единая точка —
`MediaAssetReferenceService` (Lesson: пагинированный скан JSONB каноническим
`BlockAssetKeys.extractTyped`; Exercise: batch по FK).

### GC алгоритм

```text
snapshot references
  → mark: orphaned_at = now() при нуле ссылок; orphaned_at = NULL при их появлении
  → grace expiry (orphaned_at + gracePeriod <= now, конфигурируется)
  → final reference check каждого кандидата (свежие запросы в оба домена)
  → physical delete (оба layout) → verify → hard-delete row
```

Идемпотентность: отсутствующий файл — не ошибка (row финализируется);
неудавшийся physical delete — row сохраняется до следующего прогона;
referenced row без файла никогда не удаляется (integrity issue в отчёт).
Транзакции постраничные; N+1 запрещён конструкцией (batch + set-difference).

### Physical orphans

Файл без MediaAsset-строки: обнаруживается `MediaStorage.inventory()`
(только UUID-файлы canonical/legacy layout; остальное — unknown, никогда
не удаляется автоматически). Удаляется при возрасте старше grace И
повторной проверке отсутствия строки (защита от in-flight upload).

### DRY_RUN и rollout

`schoolpoint.media.gc.dry-run` default `true`: первый production-запуск
только отчитывается (кандидаты, physical orphans, unknown files, integrity
issues), ничего не меняя — включая `orphaned_at`. Dry-run показывает реальную
would-be популяцию той же таблицей классификации, что production mark-фаза
(`wouldBeMarked` / `wouldBeCleared` в отчёте). Переключения DRY_RUN → LIVE
автоматически нет и не будет: только явным `MEDIA_GC_DRY_RUN=false` после
инспекции отчёта.

Каждый прогон пишет канонический summary (DRY_RUN и LIVE различаются полем
`mode`; `deleted` vs `wouldBe*` не смешиваются):

```text
MediaAsset GC completed: mode=DRY_RUN scanned=10000 wouldBeMarked=120
wouldBeCleared=15 marked=0 cleared=0 deleted=0 physicalOrphansDeleted=0
physicalOrphansReported=7 unknownLocations=2 integrityIssues=1 errors=0
durationMs=... startedAt=... finishedAt=...
```

Метрики (Micrometer, префикс `media.gc`): `runs` (tag `mode=dry_run|live`),
`assets.marked/cleared/deleted`, `files.deleted`, `errors`,
`run.duration` (Timer). При старте прогона логируется effective configuration
(`enabled/dryRun/gracePeriod/batchSize/cron`, без secrets).

Порядок rollout:

```text
1. Deploy (dry-run=true)
2. Run, inspect report
3. Validate candidate population:
   - wouldBeMarked — ожидаемые orphans, без shared/referenced
   - physicalOrphans — ожидаемые потерянные файлы
   - unknownLocations — только известный мусор, иначе investigate
   - integrityIssues — разобрать каждую (referenced row без файла)
   - errors — 0 (иначе investigate и повторный dry-run)
4. Only after explicit approval: dry-run=false
5. После включения live снова проверить summary (deleted/errors/duration)
```

## S3/MinIO

`MediaStorage` (`save/open/exists/delete` по непрозрачному ключу) заменяется
без изменения domain-модели; shard маппится в object-key префикс.
