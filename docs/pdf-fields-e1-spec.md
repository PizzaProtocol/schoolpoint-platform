# Спецификация E1 — фундамент сохранения, геометрии и экспорта PDF-упражнений

> Область: **Exercise** (`PdfQuestionComposer` / `InteractivePdfFullscreenEditor` → `ExerciseSolverDialog` → `submit` / export).  
> `LessonPdfHost` (`fillPersistence="ephemeral"`) и `InteractivePdfCard` не расширяем в E1, но общий маппер и правки `PdfEditorCore`/`pdfSerializer` не должны ломать их сборку и текущие тесты.
>
> Модификации к первоначальной версии: `knownServerIds` не append-only; симметричный reconciliation аннотаций; строгий порядок мутаций и возврат `version`/`ETag` из всех мутирующих ручек; симметричный `eps` для CropBox.

---

## 0. Общие артефакты и решения

### 0.1. Новые shared-константы и модули

**Frontend**
- `frontend/src/features/pdf-form/model/pdfFieldMapper.ts` — единый pure-модуль маппинга полей и аннотаций (L3).
- `frontend/src/features/pdf-form/model/pdfFieldConstraints.ts` — общие константы `fontSize` и геометрии.
- Новые reducer-actions `RECONCILE_IDS` / `RECONCILE_ANNOTATION_IDS` (или один action с двумя map) + pure helpers `reconcileFieldIds` / `reconcileAnnotationIds`.

**Backend**
- `PdfPageGeometryDto` — новый DTO в `application/dto/pdf/`.
- `PdfPageGeometryValidator` (или метод в `PdfFieldGeometryValidator`) — валидация входной геометрии страниц.
- Новая Flyway-миграция.

### 0.2. `fontSize` — единый контур

Сейчас три разных диапазона:
- UI `PdfFieldProperties.tsx:105-133` — `8..48`;
- reducer `editorReducer.ts:575` — `6..72`;
- backend `PdfFieldGeometryValidator.java:65-66, 214-222` — `> 0 && <= 200`.

**Решение:** зафиксировать `MIN_FONT_SIZE_PT = 6`, `MAX_FONT_SIZE_PT = 72` во всех слоях. Перед изменением backend прогнать `PdfFieldValidationIntegrationTest` и проверить, нет ли фикстур с `fontSize > 72` / `> 200`; при наличии — обновить их осознанно, не расширяя контракт обратно.

### 0.3. Flyway-версия

Фактический максимум в `backend/src/main/resources/db/migration` — `V229` **плюс** датовые миграции `V2024_12_03_01` … `V2024_12_04_03`, которые в Flyway сортируются **выше** `V229`. Поэтому `V230__...` может оказаться out-of-order на уже применённых БД.

**Требование:** перед созданием миграции проверить `flyway_schema_history` в целевой БД и выбрать версию строго выше максимальной применённой. Для репозитория сейчас безопасный пример — `V2026_12_27_01__add_page_geometry_to_pdf_exercise_documents.sql` (или согласованный командой следующий датовый номер). Не использовать `V230` без проверки.

---

## 1. E1.1 — Контракт ID, `clientKey`, единый mapper и reconciliation

### 1.1.1. Backend DTO и API

#### `PdfExerciseFieldDto` (`backend/src/main/java/ru/ildar/schoolpoint/education/application/dto/pdf/PdfExerciseFieldDto.java`)

Добавить последний компонент record:

```java
String clientKey
```

- `clientKey` — **только transport-поле для корреляции запроса/ответа**, в БД не хранится, в сущности отсутствует.
- `id`:
  - непустой и принадлежит документу → обновление in-place, ID сохраняется;
  - `null` → создание, UUID генерирует JPA/сервер;
  - непустой и не найден в документе → `BUSINESS_CONFLICT` (409) — **текущую защиту не ослаблять**.
- Javadoc привести в соответствие с фактическим поведением: убрать обещание «неизвестный id получает новый UUID» (`PdfExerciseFieldDto.java:14-21`).
- Добавить совместимые overload-конструкторы без `clientKey` (или все вызовы обновить), чтобы не ломать существующие тесты и сервисные вызовы.

`PdfExerciseAnnotationDto` — аналогично добавить `clientKey` последним компонентом и overload-конструктор.

#### `PdfFieldService` (`PdfFieldService.java:177-239`, `:300-342`)

- В `bulkReplaceFields`:
  - для `dto.id() == null` создавать `PdfExerciseFieldEntity` как сейчас;
  - запомнить соответствие `clientKey ↔ сохраняемая сущность` (например, `List<SavedRef<entity, clientKey>>`), после `saveAll` вернуть DTO с каноническим `id` и исходным `clientKey`;
  - для существующего `id` — обновлять in-place, возвращать `clientKey` из входящего DTO (или `null`);
  - `clientKey` игнорировать при поиске существующих записей и не использовать как ID.
- То же для `bulkReplaceAnnotations`.
- Правило маппинга: `mapFieldsToDto` не берёт `clientKey` из entity (его там нет); сервис собирает ответ, добавляя `clientKey` из входящего списка по позиции/ссылке.

**Тесты backend:**
- новый документ без полей + `replaceFields([{id:null, clientKey:"tmp-1", ...}, {id:null, clientKey:"tmp-2", ...}])` → оба сохранены, каждый получил уникальный серверный UUID, `clientKey` вернулись в ответе;
- повторный save с этими серверными UUID → обновление in-place, IDs не меняются;
- чужой UUID → 409 (существующий тест сохраняется);
- то же для аннотаций;
- тест на `clientKey` при обновлении существующего поля.

### 1.1.2. Frontend: единый `pdfFieldMapper.ts`

Модуль не должен импортировать типы из `content-studio/exercises` — иначе получим обратную зависимость `pdf-form → content-studio`. DTO-интерфейсы вынести в `pdf-form/model/pdfFieldMapper.ts` (или в `shared`), а API-слой Content Studio пусть импортирует/реэкспортирует их.

Разделить API на физически разные типы/функции:

```ts
export interface EditorPdfFieldDtoInput { /* все поля, включая correctAnswers, caseSensitive, exactMatch, fontSize, textColor, clientKey */ }
export interface StudentPdfFieldDtoInput { /* только безопасные поля: id, pageIndex, sortOrder, x,y,w,h, fieldType, name, required, readOnly, fontSize, textColor */ }

export function fromEditorFieldDto(dto: EditorPdfFieldDtoInput): PdfExerciseField
export function toEditorFieldDto(field: PdfExerciseField, opts: { persistedId: boolean; clientKey?: string }): EditorPdfFieldDto
export function fromStudentFieldDto(dto: StudentPdfFieldDtoInput): PdfExerciseField
```

Требования:
- `fromEditorFieldDto` парсит `correctAnswers` (JSON-массив строк, fallback для не-JSON — как в `InteractivePdfFullscreenEditor.parseCorrectAnswersRaw`), `caseSensitive`, `exactMatch`, `fontSize`, `textColor`;
- `toEditorFieldDto` сериализует `correctAnswers` в JSON-строку/`null`, все флаги, `fontSize`, `textColor`, `clientKey`;
- `fromStudentFieldDto` **не принимает и не возвращает** `correctAnswers`, `value` как ответ, `clientKey` — ограждение на уровне типов;
- заменить пять копий маппинга:
  - `PdfQuestionComposer.tsx:45-68`;
  - `ExerciseEditorPage.tsx:407-423, 475-491, 614-631`;
  - `InteractivePdfFullscreenEditor.tsx:60-86, 228-247`;
  - `InteractivePdfCard.tsx:93-109, 562-581`;
  - `usePdfExerciseSolve.ts:19-64`;
  - общие мапперы аннотаций тоже вынести из `InteractivePdfCard`/`InteractivePdfFullscreenEditor` в `pdfAnnotationMapper` или тот же модуль.

### 1.1.3. Как отличать новое поле от сохранённого (поля и аннотации)

Backend по-прежнему отклоняет незнакомый непустой `id`, поэтому клиент должен знать, какие `id` уже серверные.

**Поля:**
- при загрузке документа из БД все `dto.id()` добавляются в `knownServerIds: Set<string>`;
- поля, созданные вручную/детектором/AcroForm-импортом в новом или существующем документе, имеют локальный `id = crypto.randomUUID()` и **не входят** в `knownServerIds`;
- при формировании DTO:
  - если `knownServerIds.has(field.id)` → `id: field.id`, `clientKey: null`;
  - иначе → `id: null`, `clientKey: field.id`;
- после каждого успешного `replaceFields`:
  - **`knownServerIds` полностью перезаписывается** текущим набором ID из ответа сервера: `knownServerIds = new Set(serverFields.map(f => f.id))` (**не append-only!**);
  - выполнить reconciliation состояния (ниже).
  Почему перезапись, а не добавление: сценарий «Удалить сохранённое поле → Сохранить → Undo → Сохранить» иначе оставит старый UUID в `knownServerIds`, отправит его на backend и получит `409 BUSINESS_CONFLICT`. При полной перезаписи восстановленное через Undo поле не входит в актуальный набор серверных ID и уйдёт как `id: null, clientKey`, корректно пересоздавшись.

**Аннотации — симметрично:**
- `knownServerAnnotationIds: Set<string>` полностью перезаписывается после каждого успешного `replaceAnnotations` текущим набором ID из ответа сервера;
- для новой аннотации: `id: null`, `clientKey: annotation.id`;
- для существующей: `id: annotation.id`, `clientKey: null`;
- после ответа — `annotationIdMap` и reconciliation аннотаций (см. §1.1.4).

Для документа, только что созданного через `createDocument`, `knownServerIds = ∅` (и `knownServerAnnotationIds = ∅`) — все поля/аннотации идут с `id:null`.

### 1.1.4. Reconciliation ID полей и аннотаций в reducer и `usePdfFormFill`

Новые actions:

```ts
| { type: 'RECONCILE_IDS'; fieldIdMap: Record<string, string>; annotationIdMap?: Record<string, string> }
```

или отдельные `RECONCILE_IDS` и `RECONCILE_ANNOTATION_IDS`.

В `editorReducer.ts` обработать атомарно:
- заменить `id` во всех `state.fields` по `fieldIdMap`;
- заменить `id` во всех `state.annotations` по `annotationIdMap`;
- заменить `selectedFieldId`, если есть в `fieldIdMap`;
- **пройти по всем `undoStack` и `redoStack`** и заменить там `id` во всех полях (`fields`) и аннотациях (`annotations`) снимков — иначе после undo/redo поле/аннотация снова получит временный id и при следующем сохранении создастся дубль;
- не менять значения полей/аннотации/историю.

Для `InteractivePdfFullscreenEditor` и `InteractivePdfCard`, которые используют собственные `useReducer`/`useEditorHistory`-обёртки, применить тот же helper к их stacks (или переиспользовать общий `reconcileFieldIdsInSnapshots` / `reconcileAnnotationIdsInSnapshots`).

**`usePdfFormFill.ts` (л. 37-55):**
- добавить метод/функцию `reconcileFieldIds(map: Record<string, string>)`;
- он должен перемапить ключи `values`, `activeFieldId` и `registerFieldRef` (если ref хранится по id);
- `fieldCompositionKey` сейчас строится из `fields.map(f => f.id).join('|')`; после reconciliation он изменится и effect сбросит значения. Нужно:
  - либо синхронно применять `reconcileFieldIds` до обновления `fields` и подавлять reset, когда изменение ключей вызвано только reconciliation;
  - либо ввести в `usePdfFormFill` стабильный `key` на поле (`clientKey`), но не тащить его в persisted DTO;
- предпочтительный вариант: функции reconciliation возвращают флаг/набор «только переименование ключей», и `usePdfFormFill` сохраняет `values` и `activeFieldId`, не сбрасывая `isDirty`.

**Тесты:**
- `editorReducer.reconcileIds.test.ts`: поле/аннотация с временным id → reconciliation → id обновлены в `fields`/`annotations`, `selectedFieldId`, `undoStack`, `redoStack`; после `UNDO` и `REDO` поле/аннотация сохраняют серверный id; значения не потеряны;
- `usePdfFormFill.reconcile.test.ts`: значения и `activeFieldId` сохраняются после замены id;
- интеграционный тест `PdfEditorCore`/`PdfQuestionComposer`: создать поле → сохранить (мок ответа с новым UUID) → значения, фокус, выбор и undo/redo остаются рабочими; второй save отправляет уже серверный id.

### 1.1.5. Очередь сохранения (race single-flight)

В `InteractivePdfFullscreenEditor` (`schedulePersist`, л. 554-590), `InteractivePdfCard`, `ExerciseEditorPage`:

- ввести **single-flight очередь**:
  - `inFlightRef`, `dirtyRef`, `pendingPayloadRef`;
  - если сохранение уже идёт, новый debounce-запуск не стартует второй запрос, а помечает `dirtyRef = true` и обновляет `pendingPayloadRef`;
  - после завершения текущего запроса, если `dirtyRef`, запустить следующий ровно один раз с **актуальным** состоянием;
  - reconciliation применять к текущему состоянию по функциональному обновлению (`setState(prev => applyMapping(prev))`), а не перезаписывать state снимком, взятым до `await`.

Это закрывает сценарий: поле `id:null` ушло в save №1, пользователь успел изменить свойство/значение и запустил save №2. Второй запрос не должен уйти с тем же `id:null` до завершения первого.

---

## 2. E1.2 — `sourcePageIndex` и геометрия страниц

### 2.1. Канонический `pageIndex`

Зафиксировать: **`pageIndex` в БД и DTO — это 0-based индекс исходной страницы PDF (`source page index`)**. Для IMAGE-документов всегда `0`.

Изменения:
- `PdfFieldGeometryValidator` (`:128-143`): вместо `pageIndex >= effectivePageCount` проверять `allowedSourcePageIndices.contains(pageIndex)`;
- сигнатуры `validateFields` / `validateAnnotations` принять `Set<Integer> activeSourcePageIndices` (или объект контекста документа) вместо `int effectivePageCount`;
- `PdfFieldService.validateFields` / `validateAnnotations` (`:753-767`) передают `Set.copyOf(document.getEffectiveSourcePageIndices())`;
- обновить Javadoc `PdfExerciseFieldDto.java:23-25` и `PdfExerciseDocumentDto` — убрать «working representation»;
- обновить `PdfFieldValidationIntegrationTest.java:373-391`: тест «`pageIndex=2` при `sourcePageIndices=[0,1]` → 400» заменить/переформулировать на «индексы вне active source set → 400; source-индекс `1` или `2` при `[1,2]` валиден»;
- добавить тесты: удаление первой/средней страницы → сохранение полей на оставшихся исходных страницах проходит; поле на удалённой странице не проходит; `serializePdf` после delete корректно ремапит `field.pageIndex` в новый PDF (уже реализовано в `pdfSerializer.ts:284-315`, закрепить тестом);
- `PdfFieldService.deletePage` / `updateSourcePageIndices` уже удаляют по source-индексу (`:480-486, 529-531`) — оставить, привести комментарии к terminology.

Дополнительно в `updateSourcePageIndices`: валидировать входной список — уникальные значения, `0 <= idx < pageCount`, не пустой (или трактовать как all? текущая семантика `setSourcePageIndices` делает пустой список → `null`; зафиксировать явно в тесте).

### 2.2. Миграция `page_geometry`

SQL (файл с версией выше максимальной существующей, см. §0.3):

```sql
ALTER TABLE pdf_exercise_documents
    ADD COLUMN page_geometry JSONB;

COMMENT ON COLUMN pdf_exercise_documents.page_geometry IS
    'Optional per-source-page PDF geometry: [{pageIndex, widthPt, heightPt, rotation, cropBoxX, cropBoxY, cropBoxWidth, cropBoxHeight}]. NULL = legacy fallback.';
```

Формат элемента:

```json
{
  "pageIndex": 0,
  "widthPt": 500.0,
  "heightPt": 700.0,
  "rotation": 0,
  "cropBoxX": 50.0,
  "cropBoxY": 50.0,
  "cropBoxWidth": 500.0,
  "cropBoxHeight": 700.0
}
```

Семантика:
- `widthPt = cropBoxWidth`, `heightPt = cropBoxHeight` — можно не дублировать, но удобно для UI; главное — `cropBoxX/Y/Width/Height` определяют допустимую область в PDF user-space;
- `rotation` — значение `/Rotate` страницы, нормализованное в `{0, 90, 180, 270}`;
- координаты полей остаются в **невращённом PDF user-space bottom-left**;
- для IMAGE-документов `page_geometry` = `NULL`; границы берутся из существующих `image_width/image_height`.

### 2.3. Java entity / DTO / endpoints

**`PdfExerciseDocumentEntity`:**
- добавить `@JdbcTypeCode(SqlTypes.JSON) @Column(name="page_geometry", columnDefinition="JSONB") private String pageGeometry;` (или типизированный JSON через converter — выбрать один вариант и покрыть тестом);
- getter/setter + метод `updatePageGeometry(String json)`;
- `configureImageSource(...)` очищает `pageGeometry = null` (IMAGE не имеет PDF-геометрии).

**DTO:**
- новый `PdfPageGeometryDto(int pageIndex, double widthPt, double heightPt, int rotation, double cropBoxX, double cropBoxY, double cropBoxWidth, double cropBoxHeight)`;
- `PdfExerciseDocumentDto` добавить `List<PdfPageGeometryDto> pageGeometry`; сохранить совместимый overload-конструктор или обновить все вызовы/тесты.

**Controller (`PdfExerciseFieldController.java`):**
- `POST /pdf-documents` и `PUT /{docId}/file`: добавить optional `@RequestParam("pageGeometry") String pageGeometryJson`;
- новый endpoint для backfill/обновления:
  - `PUT /api/v1/exercises/{exerciseId}/pdf-documents/{documentId}/page-geometry`
  - `@PreAuthorize(EXERCISE_EDIT)`
  - тело: `List<PdfPageGeometryDto>`
  - object-level проверка `requireExerciseEditable` + `requireDocumentInExercise`
  - для IMAGE — 400 «IMAGE documents do not have PDF page geometry»;
  - возвращает `PdfExerciseDocumentDto`.

**Источник данных на frontend:**
- на загрузке PDF вычислить по `PDFDocumentProxy`:
  - для каждой страницы `page.getViewport({ scale: 1 })` даёт `view`/`viewBox` и `rotation`; точнее использовать `page.view` (`[xMin, yMin, xMax, yMax]` — CropBox ∩ MediaBox) и `page.rotate`;
  - сформировать `pageGeometry` по всем страницам;
- передавать при `createDocument`, `updateDocumentFile` (add-pages), а для legacy-документа без `pageGeometry` — дослать через новый endpoint при открытии/сохранении;
- после получения документа из БД хранить `pageGeometry` в состоянии/ref и отдавать в `PdfViewer`/`PdfPage` для координатных проверок (E2.1 дополнительно использует rotation/CropBox для UI-координат).

**Валидация входной `pageGeometry` (`PdfPageGeometryValidator`):**
- `pageGeometry == null` — допустимо только как legacy/for backward compat;
- если не null:
  - непустой список, без дубликатов `pageIndex`;
  - все `pageIndex` в `[0, pageCount-1]` (для PDF);
  - все числа конечные (`Double.isFinite`), `widthPt > 0`, `heightPt > 0`, разумный верхний предел (например, `<= 20_000 pt`, согласовать с продуктом/фикстурами);
  - `cropBoxWidth > 0`, `cropBoxHeight > 0`, `cropBoxX/cropBoxY` в разумных пределах (например, `|coord| <= 100_000`);
  - `rotation ∈ {0, 90, 180, 270}`;
  - для `createDocument` с известным `pageCount` рекомендовать полноту списка (все страницы), либо явно разрешить частичный список с fallback A4 для отсутствующих (лучше — требовать полный список для новых загрузок; для backfill разрешить полный).
- `PdfFieldService.createDocument`/`updateDocumentFile`/`updatePageGeometry` валидируют и сохраняют JSON; при `updateFile` с новой `pageCount` старый `pageGeometry` не должен оставаться от прежнего файла — либо требовать новый, либо очищать и сбрасывать на fallback до прихода нового.

### 2.4. `PdfFieldGeometryValidator` с учётом CropBox/rotation

Ключевое исправление:

- для PDF-документа с `page_geometry`:
  - `minX = cropBoxX`, `maxX = cropBoxX + cropBoxWidth`;
  - `minY = cropBoxY`, `maxY = cropBoxY + cropBoxHeight`;
  - проверять `x >= minX - eps`, `x + width <= maxX + eps`;
  - проверять `y >= minY - eps`, `y + height <= maxY + eps`;
  - **симметричный `eps` на нижней/левой и верхней/правой границах** (чтобы погрешности округления `PageViewport.convertToPdfPoint` на краю страницы не давали ложный `400`);
  - **не** заменять `maxX` на `widthPt` и не менять оси при `rotation 90/270`, потому что поля хранятся в невращённом user-space;
  - `width/height` полей по-прежнему проверяются на положительность и `MIN_FIELD_WIDTH_PT = 20`, `MIN_FIELD_HEIGHT_PT = 8`.
- для legacy PDF без `page_geometry`: fallback `[0, 0, 595, 842]` (A4) с debug-warn; после backfill поведение становится корректным.
- для IMAGE: `pageIndex == 0`, bounds `[0, imageWidth] × [0, imageHeight]` как сейчас (также с симметричным `eps`).
- `PdfFieldService.pageWidthOf/pageHeightOf` (л. 719-751) удалить/заменить на `PageBoundsResolver`, который:
  - для PDF берёт `pageGeometry` из entity;
  - для IMAGE — `imageWidth/imageHeight`;
  - иначе A4 fallback.
- annotations (`PdfFieldGeometryValidator.validateAnnotation`, `:263-400`) перевести на те же bounds, active source page set и симметричный `eps`; особенно `TEXT_BOX.points` и `HIGHLIGHT.rects` — проверять в пределах CropBox.

Обязательные тесты:
- `CropBox [50, 50, 500, 700]`, поле `x=460, width=40` (x+width=500) → валидно; `x=501` или `x=10` → 400; на границе `x=50-1e-6` / `x+width=500+1e-6` → валидно за счёт симметричного `eps`;
- страница `Letter 612×792` с `pageGeometry` → поле у правого края валидно (сейчас A4 даёт 400);
- `rotation=90/270` с `pageGeometry`: координаты в невращённой системе валидны по `[cropBoxX..+w] × [cropBoxY..+h]`;
- `pageGeometry` с NaN/Infinity/rotation=45/отрицательным width/дубликатом pageIndex → 400;
- legacy `pageGeometry=null` → сохраняется fallback A4 (документированный тест);
- IMAGE с переданной pageGeometry → 400;
- удаление страницы + сохранение полей на оставшихся source-индексах.

---

## 3. E1.3 — Полный маппинг полей и аннотаций в Content Studio composer

### 3.1. Поля

Использовать `pdfFieldMapper` в:
- `PdfQuestionComposer.tsx` — заменить локальный `mapDtoToField` (л. 45-68) на `fromEditorFieldDto`; состояние должно сохранять `correctAnswers`, `caseSensitive`, `exactMatch`.
- `ExerciseEditorPage.tsx`:
  - `handleCreatePdfDraft` (legacy draft path, л. 407-423) и `handleCreatePdfImmediate` (л. 475-491) — использовать `toEditorFieldDto`, включая answer-поля;
  - `handleUpdatePersistedPdf` (л. 614-631) — то же; не терять поля при сохранении.
- `InteractivePdfFullscreenEditor.tsx` / `InteractivePdfCard.tsx` — перевести на общий `pdfFieldMapper` / `pdfAnnotationMapper`; сохранить их существующую поддержку `correctAnswers`.
- `usePdfExerciseSolve.ts` — перевести на `fromStudentFieldDto`, не используя editor-маппер.

### 3.2. Аннотации в composer

- `PdfFormEditorProps` (`PdfFormEditor.tsx:6-15`) добавить:
  - `initialAnnotations?: PdfAnnotation[]`;
  - `onAnnotationsChange?: (annotations: PdfAnnotation[]) => void`;
  - прокинуть в `PdfEditorCore` (`initialAnnotations` уже есть, л. 43-45) и подписаться на изменения через новый callback или существующий `onRuntimeSliceChange`.
- `PdfEditorCore` уже хранит `state.annotations` и меняет их через reducer; в `PdfQuestionComposer`:
  - состояние `currentAnnotations: PdfAnnotation[]`;
  - при загрузке existing документа брать `existingDocument.annotations` и маппить через общий annotation mapper;
  - при `onAnnotationsChange` обновлять `currentAnnotations`;
  - расширить `PdfExerciseDraft` полем `annotations: PdfAnnotation[]` (или в draft-путь);
  - `handleCreatePdfImmediate`/`handleCreatePdfDraft` после `replaceFields` сохранять аннотации через `replaceAnnotations` (с версией, см. §3.3);
  - `handleUpdatePersistedPdf` принимать `annotations` и сохранять их, если они изменились; не отправлять `replaceAnnotations` с пустым списком, если аннотаций не было и они не менялись.
- `LessonPdfHost` уже использует `initialAnnotations`/`onRuntimeSliceChange`; убедиться, что расширение `PdfFormEditor` не меняет его поведение.

### 3.3. Строгий порядок мутаций и `version`/ETag

**Порядок сохранения (строго):**

1. **Структурные изменения документа** — `updateDocumentFile` (`ADD_PAGES`), `updatePageGeometry` (legacy backfill), `updateSourcePageIndices` → обновить локальную `version` из ответа.
2. **`replaceFields(..., expectedVersion = currentVersion)`** → обновить локальную `version` из ответа/ETag.
3. **`replaceAnnotations(..., expectedVersion = currentVersion)`** — только если аннотации действительно менялись → обновить локальную `version`.

Если `updateSourcePageIndices` или `updateDocumentFile` (`ADD_PAGES`) идут после `replaceFields`, поля на новых страницах упадут с `400` (validator увидит `pageIndex` вне актуальной геометрии/диапазона). Поэтому структурные мутации — всегда до полей/аннотаций.

**Все ручки, меняющие документ** (`updateDocumentFile` / `updateSourcePageIndices` / новый `PUT /page-geometry`), должны:
- возвращать обновлённый `PdfExerciseDocumentDto` (с актуальным `version`);
- возвращать `ETag` (единый формат, см. ниже);
- клиент обновляет локальную `version` **сразу** после каждого такого вызова — включая тихий backfill геометрии, — чтобы следующий `replaceFields` не получал ложный `409`.

**`expectedVersion` и ETag:**
- backend уже проверяет `expectedVersion` в `PdfFieldService.bulkReplaceFields/bulkReplaceAnnotations` (`:150-169`, `:264-280`) и возвращает `ETag` (`PdfExerciseFieldController.java:167-169, 205-207`);
- `ApiClient` (`frontend/src/shared/api/client/ApiClient.ts`) сейчас возвращает только `response.data`; добавить `putWithMeta`/`requestWithMeta` с `{ data, headers }`, не ломая существующие вызовы;
- `pdfExerciseDocumentApi.replaceFields/replaceAnnotations` возвращают `{ fields, version }` (парсинг ETag с нормализацией кавычек/W);
- при 409 (`ConflictError`) не терять локальные изменения, показывать понятную ошибку/предложить перезагрузку; в `ExerciseEditorPage.handleUpdatePersistedPdf` сейчас ошибка только логируется (`:643-645`) — выводить в UI;
- если аннотации не менялись — не двигать версию лишним `replaceAnnotations`.

---

## 4. E1.4 — `textColor` в `pdfSerializer.ts`

Проблема: `const textColor = parseTextColor(field.textColor)` (`pdfSerializer.ts:359`) не используется.

Изменения:
- передавать `textColor` в `textField.addToPage(page, { x, y, width, height, borderWidth: 1, font: ptSans, textColor })`;
- проверить, что `/DA` (`textField.acroField.getDefaultAppearance()`) и appearance stream получают RGB-цвет для `#RRGGBB`/`#RGB`; для невалидного/пустого — fallback `rgb(0,0,0)`;
- убедиться, что `updateAppearances(ptSans)` после `setText` не перезаписывает цвет обратно в чёрный; при необходимости задать цвет через `setTextColor`/widget color;
- прогнать `pdfSerializer.textColor-fontSize.test.ts` — все 9 ранее падающих тестов должны стать зелёными;
- добавить тест на `FLATTEN`: извлечь цвет из appearance stream/операторов `rg` (или проверить `/DA` + визуально через pdf-lib), чтобы цвет сохранялся и в flattened PDF;
- не менять существующие кириллические и TRUE_FALSE ветки, повторно прогнать 21 тест.

---

## 5. E1.5 — `expectedVersion`/ETag, логи, ошибки AcroForm, лимиты

### 5.1. `expectedVersion` и ETag

**Backend** уже:
- проверяет `expectedVersion` в `PdfFieldService.bulkReplaceFields/bulkReplaceAnnotations` (`:150-169`, `:264-280`);
- возвращает `ETag` в `PdfExerciseFieldController.java:167-169, 205-207`.

**Frontend:**
- `ApiClient` добавить метод с возвратом headers (см. §3.3).
- В `pdfExerciseDocumentApi.replaceFields/replaceAnnotations`: возвращать `{ fields, version }`.
- Хранить `expectedVersion`:
  - в `PdfQuestionComposer`/`ExerciseEditorPage` — из `existingDocument.version` и обновлять после каждого сохранения;
  - в `InteractivePdfFullscreenEditor` — из `pdfDocument.version` + `ETag`;
  - в `InteractivePdfCard` — из `document.version` + `ETag`.
- Передавать `expectedVersion` во все `replaceFields`/`replaceAnnotations`.
- При 409 (`ConflictError`): не терять локальные изменения, показать пользователю понятное сообщение/предложить перезагрузить; в `ExerciseEditorPage.handleUpdatePersistedPdf` сейчас ошибка только логируется (`:643-645`) — показывать в UI/setPdfSaveError.
- Backend: привести `ETag` к корректному HTTP-формату (кавычки) или явно задокументировать; тест контроллера на `ETag = version + 1` и на 409 при stale `expectedVersion`.

### 5.2. Гигиена логирования и ошибок

- Удалить `console.log('[PDF SAVE API START] ... sampleValues ...')` (`ExerciseEditorPage.tsx:630`); оставить только безопасные dev-метрики без `value`/`correctAnswers`/ответов ученика. Проверить `console.log` в остальных PDF-путях; существующий тест `PdfQuestionComposer.test.tsx` на отсутствие console.log расширить на `ExerciseEditorPage`.
- `usePdfDocument.ts:206-217`: сейчас любая ошибка `extractAcroFieldsRobust` превращается в `fields=[]`, `diagnostics=null`. Ввести состояние `extractionError`/`extractionDiagnostics` (различать «AcroForm полей нет» и «ошибка парсинга»):
  - `PdfQuestionComposer`/`PdfFormEditor` показывают ошибку загрузки AcroForm;
  - не блокировать ручное создание полей/детектор;
  - добавить тест `usePdfDocument.test.ts` с rejected extractor.
- `PdfFieldGeometryValidator` — новые константы `MIN_FONT_SIZE_PT=6`, `MAX_FONT_SIZE_PT=72`; проверить/обновить `PdfFieldValidationIntegrationTest` и `PdfFieldGeometryValidatorTest`, где встречаются `fontSize=201` и т.п.
- `PdfFieldService.updateDocumentFile`: если `pageCount` уменьшился, удалять поля/аннотации с `pageIndex >= newPageCount` или явно требовать пустой список / запрещать; добавить тест. Согласовать с `sourcePageIndices` после merge.

---

## 6. Матрица тест-кейсов E1

### Backend

| Область | Тест | Ожидание |
|---|---|---|
| ID-контракт | `replaceFields` с `id=null, clientKey` × 2 | 2 записи, серверные UUID, `clientKey` возвращены |
| ID-контракт | повторный save с серверными id | in-place update, id не меняются |
| ID-контракт | чужой/удалённый id | 409 `BUSINESS_CONFLICT` (регресс) |
| ID-контракт | аннотации с `id=null + clientKey` | серверные UUID + echoed clientKey |
| ID-контракт | после удаления поля/аннотации ответ не содержит удалённый id | `knownServerIds` перестраивается, Undo-поле уходит как `id:null` |
| pageIndex | `sourcePageIndices=[1,2]`, field.pageIndex=1/2 | 200 |
| pageIndex | `sourcePageIndices=[1,2]`, field.pageIndex=0/3 | 400 |
| pageIndex | удалить page 0, затем save полей на оставшихся | 200 |
| Геометрия | Letter 612×792 + pageGeometry | поле у края валидно |
| Геометрия | CropBox `[50,50,500,700]`, x=460..500 | валидно; x=501/10 → 400 |
| Геометрия | границы CropBox ± eps (`minX - eps`, `maxX + eps`) | валидно (симметричный eps) |
| Геометрия | rotation 90/270 + pageGeometry | координаты в невращённой user-space валидны |
| Геометрия | pageGeometry NaN/Inf/rotation 45/дубликат/отрицательный размер | 400 |
| Геометрия | pageGeometry=null legacy | fallback A4 (регресс-документация) |
| Геометрия | annotations HIGHLIGHT/TEXT_BOX в CropBox/за границей | валидно/400 |
| Геометрия | IMAGE + pageGeometry | 400 |
| Версия | stale `expectedVersion` | 409 |
| Версия | успешный save | ETag = version+1 |
| Версия | updateSourcePageIndices/updatePageGeometry возвращают актуальную version и ETag | клиент обновляет version до replaceFields |
| Размеры | fontSize 6/72 валидно; 5/73 → 400 | по новым константам |
| Попытки | create fields (null id) → submit answers с полученными id | attempt сохранён, статусы корректны |
| Попытки | удалить поле → старые attempt остаются со snapshot | без падения |
| UpdateFile | уменьшение pageCount с полями на удалённых страницах | поля удаляются/отклоняются по выбранной семантике |

### Frontend

| Область | Тест | Ожидание |
|---|---|---|
| Mapper | editor DTO roundtrip `correctAnswers/caseSensitive/exactMatch/fontSize/textColor/required/readOnly` | без потерь |
| Mapper | student DTO не содержит/не принимает эталоны и value | типы и runtime не пропускают |
| Mapper | annotation roundtrip + `clientKey` | без потерь |
| Reducer | `RECONCILE_IDS` для полей и аннотаций | обновляет fields, annotations, selectedFieldId, undoStack, redoStack; undo/redo сохраняют server id |
| Reducer | delete saved field → save (ответ без id) → undo → save | `knownServerIds` перезаписан, поле уходит `id:null + clientKey`, нет 409 |
| Fill | `usePdfFormFill.reconcileFieldIds` | values/activeFieldId/isDirty сохраняются, нет reset |
| Persistence | новый field/annotation → save | отправлены `id:null + clientKey`; после ответа state id обновлён; values/focus сохранены |
| Persistence | повторный save | отправлены server id; `clientKey` не используется как id |
| Persistence | race: save в полёте + новое изменение | нет параллельного дубля с `id:null`; после завершения уходит один coalesced save с актуальным состоянием |
| Persistence | structural changes → fields → annotations | строгий порядок; каждая мутация с актуальной version; annotations только при изменении |
| Persistence | 409 | UI показывает ошибку, локальные данные не теряются |
| Persistence | create draft с annotations | `replaceFields` → `replaceAnnotations` с корректной версией |
| Composer | existing doc с correctAnswers/annotations | загружается и сохраняется без потери |
| Logging | сохранение PDF | `console.log` не вызывается; sample values не логируются |
| Extraction | `extractAcroFieldsRobust` reject | UI показывает ошибку, не путает с «полей нет» |
| Serializer | `textColor-fontSize.test.ts` | 14/14 passed |
| Serializer | flatten textColor | цвет в AP/DA сохранён |
| Serializer | кириллица/TRUE_FALSE (регресс) | 21 passed |
| Coordinates | source page indices после delete/add | serializer и UI используют source-индекс согласно контракту |

---

## 7. Порядок реализации и критерии готовности

1. **E1.1** — DTO `clientKey`, сервис, `pdfFieldMapper`, `RECONCILE_IDS` для полей/аннотаций, `usePdfFormFill`, single-flight очередь.  
   *Готово, если:* новый документ с найденными/ручными полями сохраняется без 409; после ответа ID обновлены везде; undo/redo и значения не теряются; повторный save обновляет in-place; удаление→save→undo→save пересоздаёт поле корректно.
2. **E1.2** — экстракция/передача `pageGeometry`, миграция, валидатор, source-`pageIndex`.
3. **E1.3** — composer: полный маппинг полей + аннотации + последовательное сохранение.
4. **E1.4** — `textColor` в serializer и flatten.
5. **E1.5** — `expectedVersion`/ETag, 409 UX, удаление чувствительных логов, ошибки AcroForm, `fontSize`-константы, cleanup при уменьшении `pageCount`.

**Выход E1:** все backend-тесты (`PdfFieldServiceTest`, `PdfFieldUpsertIntegrationTest`, `PdfFieldValidationIntegrationTest`, `PdfExerciseAnswerServiceTest`, новые тесты geometry/version), frontend-тесты (`pdf-form`, `content-studio/exercises`, `lesson-editor` smoke) зелёные; ручной сценарий `загрузка PDF → auto-detect/manual → save → reload → student solve → export` проходит на обычном A4, Letter, CropBox и rotation-документе.
