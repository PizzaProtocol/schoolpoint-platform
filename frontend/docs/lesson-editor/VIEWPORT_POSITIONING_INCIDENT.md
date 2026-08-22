# Lesson Editor — Viewport / Content Positioning

Type: технический incident / root-cause record + архитектурное решение
Date: 2026-08-22
Scope: `frontend/src/features/lesson-editor/components/CanvasViewport.tsx`, `@xyflow/react@12.11.2`
Status: исправление применено и верифицировано (см. §8)

> Назначение документа: зафиксировать доказанную причину инцидента «контент урока
> невидим на canvas» и окончательное решение, чтобы в будущем никто не вернулся к
> неработающим вариантам `useNodesInitialized()`, `getNodes().measured` или polling.

---

## 1. Симптом

При открытии Lesson Editor содержимое урока существовало в состоянии (`editorStore`) и в React Flow,
но визуально отсутствовало на canvas.

Особенно воспроизводилось у уроков, где `block.position` находится далеко от origin, например:

```
x ≈ 3000
y ≈ 2400–2800
```

React Flow оставался с viewport:

```json
{ "x": 0, "y": 0, "zoom": 1 }
```

Ноды физически существовали и присутствовали в DOM, но находились за пределами видимой области canvas.
При ручном нажатии React Flow **Controls → Fit View** содержимое сразу появлялось — то есть сами ноды,
их размеры и координаты были корректны; не выполнялся только автоматический первичный `fitView()`.

## 2. Архитектурный контекст

- Используется `@xyflow/react@12.11.2`.
- Lesson Editor работает в **controlled nodes mode**: `<ReactFlow nodes={nodes} onNodesChange={...}>`.
- Viewport **не является** controlled application state — приложение не передаёт `viewport` /
  `defaultViewport` как источник истины и не хранит его копию.
- Viewport хранится во внутреннем React Flow store (владелец — React Flow).
- `editorStore` **не является** владельцем viewport.
- localStorage **не является** источником viewport (в localStorage живёт только layout-оверлей
  блоков: позиции/размеры/insertion — отдельная сущность).
- Application-level копии viewport не существует.

Отдельно зафиксировать контракт:

> `fitView()` изменяет **только** viewport React Flow `{x, y, zoom}`.
>
> Он НЕ должен и не может изменять:
> - `block.position`;
> - позиции в `editorStore`;
> - revision документа;
> - payload autosave.

Поэтому автоматический `fitView()` — это чисто презентационная операция и не пересекается с
персистентным слоем.

## 3. Root Cause

В `@xyflow/react v12.11.2` в controlled mode:

```ts
reactFlow.getNodes()
```

возвращает пользовательский массив nodes (тот же массив, что передан в проп `nodes`,
shallow-copies элементов).

Measurement же (`measured.width` / `measured.height`) записывается во **внутренние** структуры
React Flow — прежде всего во внутренний индекс `nodeLookup` (запись производится действием
`updateNodeInternals` внутреннего system-store при dimension changes от ResizeObserver нод) —
и **не возвращается обратно** в controlled `nodes` как актуальное measurement state.

Доказательство по исходникам библиотеки (`node_modules/@xyflow/react@12.11.2`):

| Факт | Место |
|---|---|
| `getNodes()` = shallow copies из store.nodes (пользовательский массив) | `react/dist/esm/index.js` ~:1088 |
| `setNodes` сохраняет пользовательский массив «как есть» | `react/dist/esm/index.js` ~:3410/:3418 |
| measurement пишется ТОЛЬКО во внутренние записи `nodeLookup` через `updateNodeInternals` | `system/dist/esm/index.js` ~:1858 |

Следствие: проверка вида

```ts
reactFlow.getNodes().every((node) => node.measured?.width > 0 /* ... */)
```

не может стать корректным gate'ом готовности нод: в этом источнике данных `measured`
остаётся пустым/устаревшим независимо от того, что React Flow уже всё измерил.

Также зафиксировать: **`useNodesInitialized()`** в данной архитектуре оказался непригоден
как gate для `fitView()` — его состояние не переходило в ожидаемое значение после
measurement round-trip в controlled mode (пересчёт флага привязан к моментам, которые в
нашей конфигурации — rebuild/adopt нод при гидрации документа — не наступают).

## 4. Почему polling был неправильным решением

Первоначальная реализация использовала rAF-polling, ожидавший:

```ts
reactFlow.getNodes().some((n) => n.measured?.width > 0)
```

Но это поле в данном источнике данных оставалось пустым (см. §3), поэтому:

- цикл доходил до `MAX_ATTEMPTS`;
- логировал `[FITVIEW POLLING EXIT] MAX_ATTEMPTS reached`;
- завершался **без вызова `fitView()`**;
- viewport оставался `{x:0, y:0, zoom:1}` → контент за экраном.

Важно: это было **не** проблемой измерения DOM самих нод — runtime-диагностика показала, что
React Flow действительно выполнял measurement и отправлял dimension changes
(`onNodeWrapperResize`/`updateNodeInternals`, в консоль приходили `[RF NODES CHANGE]`
с `type:"dimensions"`; кнопка Controls Fit View работала и двигала transform).

Проблема была в том, что приложение проверяло **НЕ ТУ структуру состояния**.

⚠️ Polling не является решением и не должен возвращаться: он принципиально не мог открыть
gate и вдобавок добавлял гонки/латенси. Удалён полностью (состояние `dimensionsMeasured`,
логи `[FITVIEW POLLING *]`, `[RF READY?]` и пр.).

## 5. Дополнительная проблема, обнаруженная во время диагностики

Ошибка React Flow:

```
[React Flow]: The parent container needs a width and a height to render the graph
```

Причина: canvas container на раннем этапе lifecycle может иметь

```
width = 0
height = 0
```

из-за flex/layout timing (MUI-разметка, вложенные flex-контейнеры).

Поэтому окончательное решение также учитывает **`containerReady`**, определяемый через
`ResizeObserver` на контейнере canvas:

- `containerReady === false`, пока `container.getBoundingClientRect()` имеет нулевые размеры;
- `fitView()` не запускается, пока контейнер не имеет ненулевых размеров
  (иначе fit вычисляется по нулевой области и даёт неверный/нулевый результат).

## 6. Final Fix

Readiness определяется подпиской на **внутренний React Flow store** через `useStore(...)`
с проверкой внутреннего индекса `s.nodeLookup` и полей `n.measured?.width > 0` /
`n.measured?.height > 0`.

Концептуальный selector:

```ts
const allBlocksMeasured = useStore(
  useCallback(
    (s: ReactFlowState) =>
      s.nodes.length > 0 &&
      Array.from(s.nodeLookup.values()).every(
        (n) =>
          n.hidden ||
          ((n.measured?.width ?? 0) > 0 &&
            (n.measured?.height ?? 0) > 0),
      ),
    [],
  ),
);
```

Принцип работы one-shot эффекта:

1. `containerReady === true` (ResizeObserver контейнера);
2. React Flow nodes существуют (`s.nodes.length > 0`);
3. все необходимые nodes имеют измеренные width/height через внутренний `nodeLookup`
   (`allBlocksMeasured === true`);
4. `initialFitDone.current === false` (для текущего `lessonId` ещё не вызывался);
5. вызывается ровно один `reactFlow.fitView({ padding: 0.15, maxZoom: 1.5 })`;
6. `initialFitDone.current = true` — повторные рендеры/изменения не триггерят новый fit.

Подписка реактивна: selector перевыполняется при изменении внутренних структур React Flow,
поэтому никакого опроса/таймеров не требуется — эффект срабатывает сам в тот кадр,
когда все условия выполнены.

### 6.1 Сброс при смене урока (SPA-навигация)

При смене `lessonId` без размонтирования компонента (переход урок A → урок B внутри editor route):

- сбрасываются `sawDocument` / `initialFitDone.current`;
- дополнительно взводится флаг `awaitingFreshMeasurement = true`;
- флаг снимается в момент, когда `allBlocksMeasured` впервые падает до `false`
  («dip»): заново принятые (adopted) ноды нового урока всегда начинают жизнь
  без `measured`, поэтому dip гарантированно наступает;
- это исключает stale-fit по измерениям СТАРОГО урока в гонке с родительским
  reset'ом editorStore (`LessonEditorPage` делает reset в effect, который
  выполняется ПОСЛЕ child-эффектов);
- нельзя использовать в качестве сигнала «документ пуст» (`blocks.length === 0`):
  кеш React Query может применить документ нового урока в том же flush, что и reset,
  и пустого состояния не будет вообще.

Итоговое условие запуска единственного fit:

```ts
if (!containerReady || !allBlocksMeasured || awaitingFreshMeasurement.current || initialFitDone.current) {
  return;
}
initialFitDone.current = true;
void reactFlow.fitView({ padding: 0.15, maxZoom: 1.5 });
```

## 7. Запрещённые варианты (anti-patterns)

| Вариант | Почему НЕ работает / запрещён |
|---|---|
| Gate на `reactFlow.getNodes().measured` | Controlled mode: `getNodes()` возвращает пользовательский массив; `measured` туда не пишется. Gate никогда не откроется (§3) |
| Gate на `useNodesInitialized()` | В данной архитектуре не переходит в готовое состояние после measurement round-trip (§3) |
| rAF/setTimeout-polling любого поля | Не решает проблему источника данных; MAX_ATTEMPTS без fitView; гонки и латенси (§4) |
| `fitView()` до `containerReady` | Нулевой контейнер → некорректный расчёт; ошибка «parent container needs a width and a height» (§5) |
| Повторный fitView на каждый рендер / после ручного pan-zoom | Один fit на mount/lessonId; ручной pan/zoom пользователя не должен перетираться |
| Хранить/копировать viewport приложения или в localStorage | Единственный владелец viewport — внутренний store React Flow (§2) |

## 8. Верификация

e2e: `frontend/e2e/zz-fix-verify.spec.ts` (уроки-фикстуры topic 307: A=617 «VP-AUDIT-A»,
блоки ~ (3000,2400)…(3050,2800); B=618 «VP-AUDIT-B», блоки в отрицательных координатах).

| Сценарий | Результат |
|---|---|
| F5 холодная загрузка урока A — авто-fit без нажатий Controls, все ноды в видимой области, ровно один fit | ✅ pass |
| SPA A→B→A (history/popstate) — каждый урок центрируется отдельно, второй fit для A после возврата | ✅ pass |
| Ручной zoom/pan после начального fit — повторного `fitView()` нет, автосейва нет | ✅ pass |
| Drag-нода → autosave PUT → reload | ⚠️ `test.fixme`: drag-persistence сломана независимым незавершённым рефакторингом layout-overlay→store (см. ниже), к viewport-фиксу отношения не имеет |

Примечания:

- Проверка «F5 → урок 403» невозможна под учёткой admin: backend отвечает
  `access-denied` для этого урока; сценарий покрыт эквивалентными фикстурами 617/618.
- Юнит-тесты `CanvasViewport.test.tsx`: мок `@xyflow/react` обязан предоставлять
  `useStore(selector)` — его использует `CanvasViewport` для initial-fit gate
  (селектор против пустого fake-store: fit в юнит-тестах не exercised).
- Известный несвязанный долг (на момент записи): `canvasAdapter.ts` применяет
  layout-override позиций только для id из `livePositions`, который в
  `deriveStableNodes` не передаётся, а `handleNodeDragStop` пишет в localStorage-оверлей
  вместо коммита `block.position` в store → autosave по драгу не отправляется.
  Это отдельная задача, НЕ часть viewport-фикса.
