# YOUTUBE block (YT-1)

Каноническая модель урока — SchoolPoint Document AST. Блок YouTube хранится
в ней как обычный блок документа:

```json
{
  "id": "3f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f",
  "type": "YOUTUBE",
  "version": 1,
  "position": { "x": 120, "y": 80 },
  "data": {
    "url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "videoId": "dQw4w9WgXcQ",
    "title": "Учебное видео",
    "startTime": 42,
    "aspectRatio": "16:9",
    "width": 640,
    "height": 360,
    "controls": true,
    "allowFullscreen": true
  }
}
```

Плоского контракта `block.x` / `block.y` / `block.width` / `block.height`
для YouTube нет и он не поддерживается: координаты всегда находятся в
`block.position`, размеры и поля видео — в `block.data`.

## Соответствие полям YT-1

| Поле YT-1 | Где хранится в Document AST | Примечание |
|---|---|---|
| `id` | `block.id` | UUID блока |
| `type` | `block.type` | канонический `YOUTUBE` |
| `x`, `y` | `block.position.x`, `block.position.y` | координаты канваса |
| `width`, `height` | `block.data.width`, `block.data.height` | 640×360 для 16:9, 360×640 для 9:16 по умолчанию |
| `url` | `block.data.url` | после сохранения сервер приводит к `https://www.youtube.com/watch?v={videoId}` |
| `videoId` | `block.data.videoId` | обязателен; должен совпадать с URL |
| `title` | `block.data.title` | обязателен, до 255 символов |
| `startTime` | `block.data.startTime` | секунды от начала видео, необязателен |
| `aspectRatio` | `block.data.aspectRatio` | `'16:9' \| '9:16'`, обязателен |
| `controls` | `block.data.controls` | boolean, по умолчанию `true` |
| `allowFullscreen` | `block.data.allowFullscreen` | boolean, по умолчанию `true` |

Служебное `embeddable` — необязательный **диагностический кэш** доступности
встраивания, а не источник истины и не часть обязательного контракта.
Серверной проверки доступности YouTube в модуле нет; значение не
верифицируется сервером и не может блокировать публикацию.
Автоматического пути заполнения сейчас также нет: редактор не вызывает
oEmbed/YouTube API, а сохранение и публикация не выполняют серверную
проверку. В текущем коде поле может появиться только из тестовой фикстуры,
внешнего инструмента или будущей интеграции YT-3. Поэтому
`YOUTUBE_NOT_EMBEDDABLE` для обычного пользовательского блока не является
гарантированным runtime-сценарием.

## Серверная проверка доступности YouTube (YT-3)

Добавлен бэкенд-прокси `GET /api/youtube/verify?videoId=...`
(`ru.ildar.schoolpoint.education.controller.YoutubeVerifyController`),
который позволяет frontend и другим сервисам проверить наличие и
доступность встраивания YouTube-видео перед публикацией урока.

### Контракт эндпоинта

| Параметр | Описание |
|----------|----------|
| `videoId` (обязательный) | Идентификатор видео YouTube, формат `^[A-Za-z0-9_-]{11}$` |

### Ответы

**200 OK** — видео проверено:
```json
{
  "status": "OK",
  "embeddable": true,
  "title": "Заголовок видео",
  "source": "data-api",
  "embeddableHeuristic": false,
  "errorCode": null,
  "message": null
}
```

| Поле | Описание |
|------|----------|
| `status` | `OK`, `EMBED_DISABLED`, `PRIVATE`, `DELETED` или `INVALID_ID`. `status === "OK"` означает `exists: true`. |
| `embeddable` | Признак доступности встраивания (если известен). `null` при `PRIVATE`/`DELETED` — статус встраивания неизвестен или недоступен. |
| `title` | Название видео (из snippet Data API или oEmbed). Может быть `null` при ошибках oEmbed. |
| `source` | `data-api` (YouTube Data API v3) или `oembed` (эвристический фолбэк) |
| `embeddableHeuristic` | `true`, если `embeddable` определён через oEmbed, а не через Data API |
| `errorCode` | Машинный код ошибки: `EMBED_DISABLED`, `PRIVATE`, `DELETED`, `INVALID_ID` |
| `message` | Человекочитаемое сообщение |

**400 Bad Request** — невалидный или пустой `videoId`:
```json
{
  "status": "INVALID_ID",
  "errorCode": "INVALID_ID",
  "message": "Invalid YouTube videoId"
}
```
Внешний запрос к YouTube не выполняется. Если параметр `videoId` отсутствует полностью,
Spring возвращает `400` до вызова контроллера (тело `INVALID_ID` не формируется).

### Стратегия проверки

1. **Валидация** `videoId` по `^[A-Za-z0-9_-]{11}$`. При невалидном ID — `400 INVALID_ID`
   без внешних запросов.
2. **Кэш** (Caffeine): успешные и негативные/ошибочные ответы кэшируются
   раздельно с разным TTL (успешные — 10 мин, негативные — 5 мин), размер
   кэша ограничен (10 000 записей, LRU-вытеснение). Негативные ответы не
   «замораживают» видео навсегда при кратковременном сбое.
3. **Основной путь** (если задан `YOUTUBE_API_KEY`):
   `GET https://www.googleapis.com/youtube/v3/videos?part=snippet,status&id={videoId}&key={key}`
   - Пустой `items` → `DELETED`. **Важное ограничение YouTube Data API v3:** для чужого приватного видео API часто возвращает пустой `items: []` (видео отсутствует в ответе), а не `privacyStatus=private`. Поэтому сервис трактует пустой `items` как `DELETED`. Ветка `PRIVATE` через Data API срабатывает только когда видео присутствует в `items` с `privacyStatus=private` (например, на собственном канале, где ключ имеет доступ).
   - `status.embeddable === false` → `EMBED_DISABLED`
   - `status.privacyStatus === 'private'` → `PRIVATE`
   - **Дефолт для отсутствующего `status.embeddable`:** оптимистичный `true` (если поле отсутствует в ответе или `status` неполный, считаем встраивание разрешённым).
   - Иначе → `200 OK` с `{ exists: true, embeddable, title }`
4. **Фолбэк** (нет ключа, квота исчерпана или ошибка сети):
   `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v={videoId}&format=json`
   - 200 → `OK` с `embeddableHeuristic=true`
   - 401/403 → `PRIVATE`
   - 404 → `DELETED`

### Таймауты и rate-limit

- Жёсткий таймаут на исходящие запросы к YouTube Data API и oEmbed — 4 сек
  (настраивается через `app.youtube.verify.request-timeout-ms`).
- Rate-limit на `GET /api/youtube/verify` по IP — 30 запросов в минуту
  (настраивается через `app.youtube.verify.rate-limit-per-minute`).
- При превышении лимита — `429 Too Many Requests` с кодом `RATE_LIMITED`.

### Согласование с YT-1

Поле `embeddable` из ответа прокси совместимо с диагностическим кэшем
`data.embeddable` в YouTube-блоке документа урока. При публикации
(`LessonDocumentPublicationService`) значение `embeddable: false`
выдаёт non-blocking предупреждение `YOUTUBE_NOT_EMBEDDABLE` и не блокирует
публикацию. Прокси YT-3 может стать источником истины для заполнения этого
кеша, но значение с клиента по-прежнему не используется для отказа в
публикации.

## startTime и embed-URL

`startTime` — **число секунд от начала видео**, не миллисекунды и не строка
формата `1m30s` в сохраняемой модели. Значение неотрицательно.

При загрузке/нормализации действует единый приоритет источников:

1. `data.startTime`, если поле присутствует (включая явный `0`);
2. legacy `data.startAt` (секунды), если `startTime` отсутствует;
3. параметр исходного URL: сначала `t`, затем `start`.

После нормализации legacy `startAt` удаляется, поэтому в сохранённом
документе не остаётся двух противоречащих источников. Таймкод из URL
извлекается **до** канонизации URL, чтобы `t=1m30s` / `start=42` не терялись
при замене ссылки на canonical watch-URL.

При формировании iframe используется следующий маппинг:

```text
https://www.youtube-nocookie.com/embed/{videoId}?start={startTime}
```

Пример: `startTime: 90` → `...?start=90`. Параметры embed-URL:

- `startTime > 0` → `start={секунды}` (дробное значение округляется вниз);
- `controls: false` → `controls=0`;
- `allowFullscreen: false` → `fs=0`, а `fullscreen` исключается из
  `allow`-атрибута iframe (legacy `allowFullScreen` не выводится, чтобы не
  дублировать политику `allow` и не вызывать предупреждение браузера);
- при `startTime` равном `0`/отсутствующем параметр `start` опускается;
  при `controls: true` и `allowFullscreen: true` соответствующие query-
  параметры не добавляются.

Дефолты `controls = true` и `allowFullscreen = true` применяются:

- на фронтенде при создании блока и при загрузке sanitized-данных;
- на бэкенде при нормализации отсутствующих полей;
- в JSON-схеме как `default`.

`aspectRatio` вычисляется при добавлении по URL в
`detectYoutubeAspectRatio(url)`:

- `/shorts/{id}` → `9:16`;
- watch / youtu.be / embed → `16:9`.

`aspectRatio` сохраняется один раз при добавлении и не пересчитывается из
текущих `width`/`height`. Ресайз на канвасе меняет layout overlay и не
превращает сохранённый `9:16` в `16:9` (или наоборот). После reload
значение `aspectRatio` остаётся тем же; изменения `width`/`height` также
проходят round-trip через `data`.

Ручного переключателя `16:9` / `9:16` в редакторе сейчас нет. Пользователь
не может изменить ориентацию отдельным контролом: значение определяется
только при добавлении URL через `detectYoutubeAspectRatio`. Если ручной
выбор появится позже, он должен быть отдельной задачей с явным правилом
обновления `aspectRatio` и размеров; текущая реализация такой пересчёт не
выполняет.

Утилита и тесты находятся в
`frontend/src/features/lesson-editor/blocks/youtube/youtubeUrl.ts` и
`youtubeUrl.test.ts`.

## UI-state и isPlaying

`isPlaying` — runtime-состояние проигрывателя. Оно не входит в
`YoutubeBlockData`; для него есть отдельный тип `YoutubeBlockUIState` в
`frontend/src/features/lesson-editor/model/types.ts`. Состояние должно жить
в локальном состоянии редактора/компонента и не может попасть в JSON урока:

- фронтенд-адаптер не копирует `isPlaying` в блок и не сериализует его;
- JSON-схема блока не содержит поля `isPlaying` и закрыта
  `additionalProperties: false` (свойство отклоняется как неизвестное, а
  Java-валидатор дополнительно проверяет его отсутствие);
- backend-нормализатор дополнительно удаляет это свойство перед сохранением.
  Это применяется и к сохранению черновика, и к публикации: в опубликованный
  snapshot `isPlaying` не попадает.

### YT-8: readOnly-рендер (студент / предпросмотр)

В `readOnly`-режиме (`YouTubeBlockPreview readOnly`, `LessonDocumentRenderer`,
`YoutubeBlock` renderer) используется общий компонент
`YouTubeReadOnlyFrame`: при валидном `videoId` сразу рендерится
интерактивный `<iframe>` через `getEmbedUrl` без обложки, Play-клика и
порога `200×200` (редактируемый режим сохраняет превью/плеер и ручки).
Атрибут `allow` содержит `fullscreen` только при `allowFullscreen`, без
`autoplay`; legacy-атрибут `allowFullScreen` не используется (иначе браузер
предупреждает, что `allow` имеет приоритет); при отсутствующем/невалидном
`videoId` показывается безопасный
placeholder «Видео недоступно». Контейнеры имеют `nodrag nopan` и
останавливают всплытие pointer/mouse-событий; iframe остаётся внутри
трансформируемого контейнера холста/предпросмотра и не корректирует
координаты вручную.

**`controls=0` в readOnly.** Настройка редактора `controls: false`
передаётся в `getEmbedUrl` как `controls=0`: в `readOnly`-плеере элементы
управления YouTube скрыты, но сам `<iframe>` остаётся интерактивным и
немедленно отображается (без обложки/Play и без требования редактируемого
порога 200×200). В `edit`-режиме для `controls: false` сохраняются
собственный крестик закрытия и выход по повторному клику по оверлею.

**Ограничение cross-origin `onError`.** `youtube-nocookie.com` —
кросс-доменный iframe: браузер может не эмитить `error` на родительский
элемент при ошибках внутри плеера (недоступное видео, сбой загрузки,
ограничения встраивания). Поэтому fallback «Видео недоступно» гарантирован
для отсутствующего/невалидного `videoId` и для явного `error`-события, но
не может надёжно перехватить все внутренние ошибки YouTube; в таких случаях
остаётся штатный экран YouTube внутри iframe.

**Унаследованный ESLint в `CanvasViewport.tsx`.** В файле остаётся
унаследованная ошибка `react-hooks/refs` (обращение к ref через
`measureBlock` в `useMemo` `contentBounds`, строка 1269; в исходном ревью
указывалась 1268) и предупреждения `react-hooks/exhaustive-deps` (строки
~1277, 3602, 3683). Они не относятся к YT-8 и вынесены в отдельный
follow-up тикет.

### YT-7: inline-плеер на холсте

`isPlaying` хранится в ephemeral UI-сторе редактора
(`editorStore.youtubePlayingBlockIds`, действия `setYouTubePlaying` /
`stopAllYouTubePlayback`, селектор `useIsYouTubePlaying`), а не в
`EditorDocument`. Компонент `YouTubeBlockPreview` рендерит `<iframe>` и
превью в одном React Flow node-контейнере (transform zoom/pan наследуется
автоматически). IFrame использует `getEmbedUrl` (`youtube-nocookie.com`,
`rel=0&modestbranding=1`, `startTime`, `controls`, `allowFullscreen`, без
autoplay). Плеер закрывается крестиком, по `Esc` (capture-обработчик не
пропускает событие глобальным хоткеям) и повторным кликом по зоне плеера
при `controls: false`; на закрытии/размонтировании исходный `zIndex` узла
восстанавливается, а событие-изоляция обеспечивается `nodrag nopan` и
`stopPropagation`. Минимальный размер активного плеера — 200×200 px.

## Публикация и embeddable:false

Публикация валидирует схему блока и непустой `videoId`. Блок с
`embeddable: false` **не блокирует публикацию**: публикация завершается
успешно, а в ответе `POST .../lessons/{id}/publish` возвращается
предупреждение:

```json
{
  "warnings": [
    {
      "code": "YOUTUBE_NOT_EMBEDDABLE",
      "blockId": "3f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f",
      "message": "YouTube video dQw4w9WgXcQ is not embeddable; publishing is allowed"
    }
  ]
}
```

`YOUTUBE_NOT_EMBEDDABLE` — предупреждение, а не ошибка валидации. Сейчас
оно строится по диагностическому кэшу `data.embeddable`; серверной проверки
YouTube API в проекте нет. Если такая проверка появится, она должна стать
источником истины и перекрывать кэш. Значение `embeddable` с клиента не
используется для отказа в публикации.
Предупреждение появляется только тогда, когда в документе уже записано
`embeddable: false`; автоматически оно не вычисляется и не гарантируется
для каждого обычного YouTube-блока.

## Совместимость

Старый фронтенд-контракт использовал `startAt` и мог не передавать новые
обязательные поля. При загрузке/сохранении адаптер и backend-нормализатор:

- читают `startAt` как legacy-алиас и сохраняют его значение в `startTime`;
- при наличии обоих полей `startTime` всегда приоритетнее `startAt`;
- JSON-схема принимает `startAt` как deprecated входной алиас, но после
  нормализации в сохранённом документе остаётся только `startTime`;
- извлекают `t` / `start` из исходного URL до его канонизации;
- заполняют отсутствующие `title` (значением `videoId`), `aspectRatio`
  (вычислением по URL), размеры и default-флаги;
- явные пустые/некорректные значения не «чинятся» молча, а отклоняются
  валидацией.

## YouTube-блок в конструкторе вопроса

Вопрос хранит линейный `content` (без canvas-координат): элемент
`{"type": "YOUTUBE", "data": {...}}` не содержит `position`/`x`/`y`, а
размеры вычисляются из `aspectRatio` (`16:9` → до 720px, `9:16` → до 360px,
`width: 100%`). Общие поля данных (`url`, `videoId`, `title`, `startTime`,
`aspectRatio`, `controls`, `allowFullscreen`, `embeddable`) вынесены в
`backend/src/main/resources/document-schema/youtube-block-data.schema.json`
и переиспользуются схемами урока и вопроса
(`question-content.schema.json`). `isPlaying` запрещён
(`additionalProperties: false` + `YoutubeBlockValidator`) и не сериализуется.

В `QuestionComposer` кнопка «Видео» открывает диалог с общим
`YouTubeUrlField` (parse → `GET /api/youtube/verify`, loading/error), а
редактирование блока показывает компактную инлайн-панель настроек (замена
URL с повторным verify, `startTime`, `controls`, `allowFullscreen`). При
`EMBED_DISABLED` блок всё равно создаётся с `embeddable: false` и
placeholder-заглушкой, чтобы автор мог заменить ссылку. Студенческий/read-only
рендер использует `QuestionYouTubeReadOnly` → `YouTubeReadOnlyFrame`
(`youtube-nocookie.com`, без autoplay). В экспорт/PDF вопросный YouTube
попадает безопасной заглушкой (иконка/название/ссылка, без iframe).
