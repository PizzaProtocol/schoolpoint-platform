# SchoolPoint Frontend — Архитектурный аудит

**Дата:** 2026-07-27
**Аудитор:** AI Frontend Architect
**Версия проекта:** 0.0.1 (shcoolpointui)
**Стек:** React 19, TypeScript 6.0, Vite 8, MUI 6, TanStack Query 5, Zustand 5, React Hook Form 7, React Router 7, Zod, Framer Motion

---

## 1. Дублирование RBAC-систем (🔴 Critical)

### Проблема
В проекте существует **две параллельные системы** для RBAC:

- `src/auth/permissions/` — `PermissionGuard`, `GuardedRoute`, `usePermissions`, `permission-codes.ts`
- `src/shared/rbac/` — `constants/permission-codes/*`, `utils/getRoleMetadata.ts`, `types/`

Обе системы определяют константы PermissionCode. `src/auth/permissions/permission-codes.ts` определяет enum `PermissionCode`, а `src/shared/rbac/constants/permission-codes/` экспортирует отдельные константы (`USER_MANAGE`, `AUDIT_READ` и т. д.). При этом маршруты в `SystemAdminRoutes.tsx` используют `PermissionCode` из `auth/permissions`, а навигационные сервисы и некоторые компоненты используют из `shared/rbac`.

### Почему это плохо
- Разные файлы permission-codes могут рассинхронизироваться
- Разработчики не знают, какую систему импортировать
- PermissionGuard и GuardedRoute создают путаницу (один использует redirect, другой — show/hide)
- Нарушение DRY и Single Source of Truth

### Рекомендация
- Удалить `src/auth/permissions/` полностью
- Перенести `PermissionGuard` и `GuardedRoute` в `src/shared/rbac/components/`
- Все permission strings должны экспортироваться из единого `src/shared/rbac/permissions.ts`
- Удалить дублирующиеся константы из `src/shared/rbac/constants/permission-codes/` или наоборот — выбрать одну систему

### Приоритет: High

---

## 2. Кастомная i18n вместо i18next (🔴 Critical)

### Проблема
В `package.json` **нет зависимости i18next**. Вместо этого реализована самодельная система переводов:

- `src/shared/i18n/useTranslation.ts` — кастомный хук
- Все файлы переводов — это статические TypeScript-объекты, которые **импортируются на этапе сборки** целиком
- 54 файла EN + 54 файла RU = 108 файлов, все загружаются в бандл при старте

В `LanguageProvider.tsx` для HE/DE/FR/ES используется fallback на английский (`HE: 'en'`, `DE: 'en'` и т.д.) — переводов для этих языков фактически нет.

### Почему это плохо
- Размер бандла содержит ~100KB+ переводов для всех языков, даже если пользователю нужен только один
- Нет lazy loading по языку (i18next поддерживает это нативно)
- Нет namespace (одна плоская структура)
- Нет интерполяции плюралов (i18next backend из коробки)
- Нет обнаружения языка браузера
- Нет кэширования переводов
- Ложная поддержка 6 языков (реально работают только EN/RU)

### Рекомендация
- Установить i18next + react-i18next + i18next-browser-languagedetector + i18next-http-backend
- Перенести переводы в JSON-файлы для lazy loading
- Разделить на namespace: `common`, `auth`, `subjects`, `programs` и т.д.
- Удалить самодельный хук `useTranslation`
- Удалить файлы `src/shared/i18n/translations/`

### Приоритет: High

---

## 3. Массовое дублирование CRUD-компонентов (таблицы + диалоги) (🔴 Critical)

### Проблема
В проекте существуют практически идентичные компоненты таблиц и диалогов:

- `SubjectTable.tsx` и `SubjectDialog.tsx`
- `LearningAreaTable.tsx` и `LearningAreaDialog.tsx`
- `SubjectTypeTable.tsx` и `SubjectTypeDialog.tsx`
- `ProgramTable.tsx` и `ProgramDialog.tsx`
- `CurriculumTable.tsx` и `CurriculumFormDialog.tsx`
- `AdministratorTable.tsx`
- `UsersTable.tsx`
- `TopicForm.tsx`, `LessonForm.tsx`, `ActivityForm.tsx`, `ProgramForm.tsx`

Все эти компоненты имеют **одинаковую структуру**: Table с TableHead, TableBody, Actions (View/Edit/Delete), Pagination, Loading skeleton. Диалоги повторяют: DialogTitle, DialogContent с form fields, DialogActions с Cancel/Save.

Различия минимальны: разный набор колонок и полей формы.

### Почему это плохо
- Нарушение DRY (десятки копий одного паттерна)
- Любое изменение в UI таблицы (стиль заголовков, пагинация, скелетон) нужно вносить в 15+ файлов
- Высокая вероятность рассинхронизации
- Новые разработчики будут копировать существующие таблицы, усугубляя проблему
- Нарушение Single Responsibility — каждый компонент отвечает и за таблицу, и за диалог

### Рекомендация
- Создать универсальный `CrudTable<T>` компонент с generic props:
  - `columns: ColumnConfig<T>[]`
  - `data`, `loading`, `pagination`
  - Встроенные actions (view/edit/delete) с колбэками
- Создать универсальный `FormDialog<T>`:
  - `fields: FieldConfig<T>[]`
  - `schema: ZodSchema`
  - Generic submit handler
- Использовать MUI DataGrid или Building Blocks (composable Table)
- Рассмотреть react-table (TanStack Table) для сложных сценариев

### Приоритет: High

---

## 4. Mock-данные в production workspace'ах (🔴 Critical)

### Проблема
Workspace-компоненты (`StudentWorkspace.tsx`, `TeacherWorkspace.tsx`, `ParentWorkspace.tsx`) содержат **жёстко закодированные массивы данных**:

```tsx
const CHILDREN = [
  { name: 'Анна Иванова', class: '5А', grade: '4.8', progress: 85, attendance: 96 },
  { name: 'Пётр Иванов', class: '7Б', grade: '4.2', progress: 68, attendance: 88 },
];
```

```tsx
const lessons = [
  { time: '09:00', subject: 'Математика', class: '5А' },
  { time: '10:00', subject: 'Русский язык', class: '5Б' },
];
```

### Почему это плохо
- Mock-данные попадают в production-сборку
- Пользователи видят фейковые данные
- Нет API-запросов для реальных данных — функциональность отсутствует
- Нарушение принципа "fail fast" — баги API не будут обнаружены
- Создаётся ложное впечатление завершённости функционала

### Рекомендация
- Заменить моки на React Query хуки
- Добавить заглушки Loading/Empty/Error states
- Если API ещё нет — использовать `placeholderData` или `initialData` из React Query, а не хардкод в JSX
- Рассмотреть MSW (Mock Service Worker) для тестового мокинга вместо встраивания данных в компоненты

### Приоритет: High

---

## 5. Два PermissionGuard с разной семантикой (🟠 Major)

### Проблема
`PermissionGuard` и `GuardedRoute` — два разных компонента, делающих одно и то же, но с разными API:

- `GuardedRoute` — оборачивает children, скрывает их при отсутствии permission
- `PermissionGuard` — с параметром `behavior: 'redirect'` — редиректит на access-denied

Оба используются параллельно в разных роутах:
```tsx
// SystemAdminRoutes.tsx — используется PermissionGuard
<PermissionGuard permission={PermissionCode.DASHBOARD_VIEW} behavior="redirect">
  <SystemAdminDashboardPage />
</PermissionGuard>

// referenceRoutes.tsx — используется GuardedRoute
<GuardedRoute permission={PermissionCode.SUBJECT_VIEW}>
  <SubjectListPage />
</GuardedRoute>
```

### Почему это плохо
- Непонятно, какой компонент когда использовать
- Разное поведение (redirect vs hide) — может привести к ошибкам безопасности
- Дублирование логики проверки permission

### Рекомендация
- Оставить один компонент `PermissionGuard` (или `RequirePermission`)
- Стандартизировать behavior: default 'hide' для элементов UI, 'redirect' для роутов
- Удалить `GuardedRoute`

### Приоритет: Medium

---

## 6. Отсутствие стратегии staleTime/Query Keys (🟠 Major)

### Проблема
В `AppProviders.tsx` конфигурация QueryClient минимальна:
```tsx
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});
```
- `staleTime` не установлен (по умолчанию 0 — все данные считаются устаревшими мгновенно)
- `gcTime` не установлен
- Нет единой стратегии query keys
- Query keys — строго типизированы, но не централизованы

Примеры из `useUsers.ts`:
```tsx
queryKey: ['users', 'list', devMode, filters.search, filters.role, filters.status, filters.page ?? 1, filters.pageSize ?? 10]
```
vs из `useUserManagement.ts`:
```tsx
export const userKeys = {
  all: ['users'] as const,
  statistics: ['users', 'statistics'] as const,
  details: (id: number) => ['users', id] as const,
};
```

**Два разных подхода к query keys в одном фиче-модуле.**

### Почему это плохо
- staleTime=0 означает, что каждый mount компонента делает fetch — даже если данные не изменились
- Нет инвалидации между списком и деталями — `queryClient.invalidateQueries({ queryKey: ['users'] })` не сработает для `['users', id]`
- Разные паттерны query keys в одном модуле — путаница
- Избыточные запросы к API

### Рекомендация
- Установить разумные дефолты: `staleTime: 30_000` (30s), `gcTime: 5 * 60_000` (5 min)
- Для reference/lookup данных — `staleTime: 10 * 60_000` (10 min)
- Создать единую стратегию query key factory для всего проекта
- Использовать `queryOptions()` для типизации
- Разделить query keys на: `entity.all`, `entity.list({filters})`, `entity.detail(id)`

### Приоритет: Medium

---

## 7. Console.log в production-коде (🟠 Major)

### Проблема
По всему проекту разбросаны `console.log` и `console.error` вызовы:

- `src/app/providers/AuthProvider.tsx`: `console.log('[AUTH_PROVIDER_STATE]', ...)`
- `src/app/router/AppRouter.tsx`: `console.warn('[CATCH_ALL] Unmatched route:', ...)`, `console.log('[TRACE] AppRouter location', ...)`
- `src/features/users/api/users-api.ts`: `console.log("[API] before assertValidId"`, `console.log("[API] response", ...)`

### Почему это плохо
- Захламляет консоль в production
- Потенциальная утечка информации о структуре приложения
- Влияет на производительность (даже минимально)
- Сигнализирует о незавершённом рефакторинге/debugging

### Рекомендация
- Удалить все `console.log` из production-кода
- Использовать structured logging (например, `loglevel` или `pino`) в development-режиме
- Для отладки использовать `import.meta.env.DEV` guard

### Приоритет: Medium

---

## 8. Непоследовательная работа с формами (🟠 Major)

### Проблема
В проекте используются **два разных подхода** к React Hook Form:

**Controller-based** (рекомендуемый для MUI):
```tsx
// SubjectDialog.tsx
<Controller
  name="name"
  control={control}
  render={({ field }) => (
    <TextField {...field} ... />
  )}
/>
```

**Register-based** (менее надёжный с MUI):
```tsx
// LearningAreaDialog.tsx, SubjectTypeDialog.tsx
<TextField
  {...register('name')}
  ...
/>
```

При этом `LearningAreaDialog` и `SubjectTypeDialog` используют `register`, а `SubjectDialog`, `ProgramDialog`, `CurriculumFormDialog` — `Controller`. Один и тот же паттерн (CRUD-диалог) реализован по-разному.

### Почему это плохо
- `register` с MUI TextField может работать нестабильно (особенно с `valueAsNumber`)
- Нет единого стандарта — разработчики путаются
- `CurriculumFormDialog` использует `useMemo(() => createSchema(t), [t])` — динамическое создание схемы, что антипаттерн для zod

### Рекомендация
- Выбрать единый подход: **только Controller** (для MUI компонентов)
- Вынести все схемы валидации в отдельные файлы (не в компоненты)
- Не создавать zod-схемы через useMemo — они должны быть статичными
- Для перевода ошибок валидации использовать transform в схеме

### Приоритет: Medium

---

## 9. Отсутствие Error Boundaries (🟠 Major)

### Проблема
В проекте нет ни одного Error Boundary компонента (кроме `WorkspaceErrorBoundary.tsx` — и тот не используется в просмотренных роутах).

Если любой компонент в дереве бросит исключение:
- React размонтирует всё приложение
- Пользователь увидит белый экран
- Нет fallback UI, нет логирования ошибок, нет кнопки "Попробовать снова"

### Почему это плохо
- Критическая ошибка в сайдбаре или хедере "уронит" всё приложение
- Нет graceful degradation
- Невозможно отследить ошибки в production (нужен Sentry или аналоги)

### Рекомендация
- Создать `ErrorBoundary` в `src/shared/components/ErrorBoundary.tsx`
- Обернуть каждый workspace-root в ErrorBoundary (чтобы падение одного не ломало другие)
- Обернуть маршруты с ленивой загрузкой в ErrorBoundary + Suspense
- Добавить `src/app/providers/ErrorBoundaryProvider`

### Приоритет: Medium

---

## 10. Navigation tree augmentation — мутация и производительность (🟠 Major)

### Проблема
`augmentNavigationTree.ts` реализует глубокое клонирование и мутацию всего дерева навигации:

```tsx
function cloneTree(tree: NavigationNode[]): NavigationNode[] {
  return tree.map((node) => ({
    ...node,
    children: node.children ? cloneTree(node.children) : [],
  }));
}
```

Аугментация происходит каждый раз при загрузке навигации (при смене workspace или visibility change). Функции `augmentEducationSection`, `augmentDeveloperSection` выполняют: клонирование всего дерева, поиск по всем узлам, удаление и вставку узлов, создание новых узлов.

### Почему это плохо
- Полное клонирование дерева — O(n) по времени и памяти на каждый вызов
- При каждом visibility change происходит ре-аугментация
- Мутация вместо иммутабельности — риск побочных эффектов
- Алгоритмы с `Array.splice` внутри итерации — O(n²) в худшем случае
- Сложность поддержки: 300+ строк кода для трансформации дерева

### Рекомендация
- Использовать иммутабельные трансформации (immer или структурный sharing)
- Кэшировать результат аугментации и инвалидировать только при изменении дерева
- Разделить на маленькие pure functions с тестами
- Рассмотреть подход "backend-driven navigation" — пусть бэкенд возвращает готовое дерево

### Приоритет: Medium

---

## 11. Отсутствие ленивой загрузки маршрутов (🟠 Major)

### Проблема
Хотя `SystemAdminRoutes`, `PlatformAdminRoutes` и другие workspace маршруты используют `React.lazy`, внутренние страницы внутри них **загружаются eagerly**:

```tsx
// SystemAdminRoutes.tsx
import { UsersPage } from '../users/pages/UsersPage';
import { UserDetailsPage } from '../users/pages/UserDetailsPage';
// ... все импорты eager
```

Это означает, что при загрузке workspace "system" сразу загружаются все его страницы: UsersPage, RolesManagementPage, AuditEventsPage, SystemHealthPage и т.д.

### Почему это плохо
- Начальная загрузка workspace содержит все его страницы
- Увеличивается размер бандла для каждого workspace
- При 20+ страницах в админке это может быть 200-500KB неиспользуемого кода

### Рекомендация
- Использовать `React.lazy()` для каждой страницы внутри workspace
- Обернуть каждую lazy-страницу в `<Suspense>` с `<PageLoader />`
- Группировать страницы по feature-модулям для code splitting

### Приоритет: Medium

---

## 12. Проблемы с навигацией — NavigationTarget как stringly-typed (🟠 Major)

### Проблема
`NavigationTarget` определён как константный объект с ~70 строковыми значениями. Однако:

- Он используется как тип `NavigationTarget` (в импортах)
- Значения — это строки, которые сравниваются через `===` 
- Нет compile-time проверки, что target валиден
- `augmentNavigationTree.ts` использует `target` как `NavigationTarget`, но функция `createNode` принимает `target?: NavigationTarget` — `NavigationTarget` это не тип, а объект

### Почему это плохо
- Если значение изменится, TypeScript не поймает ошибку
- Смешение объекта-пространства имён и типа
- Нет гарантии, что переданный string — это валидный NavigationTarget
- Требуются ручные тесты или runtime-проверки

### Рекомендация
- Определить `export type NavigationTarget = (typeof NavigationTarget)[keyof typeof NavigationTarget]`
- Использовать `satisfies` для гарантии полноты маппингов
- Рассмотреть union type вместо const object

### Приоритет: Low

---

## 13. Отсутствие тестов (🟠 Major)

### Проблема
При 856 файлах в проекте найдено всего ~25 тестовых файлов (`*.test.ts`, `*.test.tsx`). Тесты покрывают:
- `AuthProvider.test.tsx`, `AppRouter.test.tsx`
- `ChangePasswordPage.test.tsx`, `ChangePasswordRequiredPage.test.tsx`
- `SessionManager.test.ts` (780 строк — хорошо)
- `useAuthMutation.test.tsx` (833 строк — хорошо)
- Несколько тестов для developer-модуля
- `NavigationIndexService.test.ts` (459 строк — хорошо)
- `NavigationRouteResolver.test.ts` (278 строк)

**Не покрыты тестами:**
- Все CRUD-страницы (Subjects, LearningAreas, Programs, Curriculum и т.д.)
- Все таблицы
- Сага сайдбара и навигации
- Design system компоненты
- Формы и валидация

### Почему это плохо
- Рефакторинг CRUD-таблиц (п.3) невозможно делать безопасно
- Нет тестов на RBAC-логику (самое критичное)
- Нет тестов на маршрутизацию с permission guards
- Регрессии будут обнаружены только вручную

### Рекомендация
- Установить минимальный порог покрытия (50% для страниц, 80% для shared/)
- Написать тесты для PermissionGuard/GuardedRoute
- Написать тесты для всех CRUD-операций (хотя бы smoke-тесты)
- Добавить тесты для augmentNavigationTree
- Использовать @testing-library/react + vitest (уже в зависимостях)

### Приоритет: Medium

---

## 14. Неиспользуемые/фиктивные языки (🟡 Minor)

### Проблема
`LANGUAGE_LABELS` в `PublicPageToolbar.tsx` включает HE/DE/FR/ES, но:
- `src/shared/i18n/useTranslation.ts` отображает их все на 'en' (HE, DE, FR, ES все резолвятся в английский словарь)
- Фактически существует только EN и RU
- На странице логина можно выбрать "English", "Русский", "עברית", "Deutsch", "Français", "Español"
- При выборе иврита или немецкого пользователь всё равно увидит английский

### Почему это плохо
- Вводит пользователей в заблуждение
- Создаёт false expectation о мультиязычности
- Мусорные кейсы в UI (LanguageSwitcher 6 пунктов)

### Рекомендация
- Убрать несуществующие языки из UI (оставить EN и RU)
- Добавлять новые языки только когда есть переводы
- Фиксить LANGUAGE_TO_DICT маппинг — он должен быть type-safe

### Приоритет: Low

---

## 15. Нарушение SRP в SettingsProvider (🟠 Major)

### Проблема
`SettingsProvider.tsx` (~~250 строк) делает слишком много:
- Читает localStorage (кэширование)
- Пишет в localStorage
- Мигрирует старые форматы данных (UTC timezone, дата, язык)
- Детектит браузерную локаль и timezone
- Fetch-ит настройки с бэкенда
- Применяет accent color
- Хранит и обновляет версию настроек
- Предоставляет оптимистичные обновления
- Реализует сложную логику fetchId для защиты от race conditions

### Почему это плохо
- God Provider — нарушение Single Responsibility
- Сложно тестировать (нужно замокать localStorage, API, браузерные API)
- Race condition защита через useRef + fetchId — хрупкий паттерн
- 250 строк для провайдера — признак того, что его нужно декомпозировать

### Рекомендация
- Разделить на: `SettingsCache` (localStorage), `SettingsSync` (API sync), `SettingsProvider` (React-обёртка)
- Вынести миграции в отдельный файл `settingsMigrations.ts`
- Вынести browser detection в хуки `useBrowserLanguage`, `useBrowserTimezone`
- Использовать React Query для кэширования и синхронизации настроек с бэкендом

### Приоритет: Medium

---

## 16. Неиспользуемый дизайн-системный компонент SettingsNav (🟡 Minor)

### Проблема
`src/shared/design-system/components/SettingsNav.tsx` — компонент навигации настроек (157 строк), который нигде не импортируется. Все настройки используют собственные макеты.

### Почему это плохо
- Мёртвый код в бандле
- Разработчики создают кастомные навигации (ProfilePage с вложенными роутами), не зная о существующем компоненте

### Рекомендация
- Удалить неиспользуемый компонент или интегрировать его в ProfilePage
- Настроить ESLint правило `no-unused-vars` для компонентов

### Приоритет: Low

---

## 17. Хранение токена в localStorage (🟠 Major)

### Проблема
`authStorageService.ts` использует `localStorage` для хранения access token и user данных:
```ts
getAccessToken: () => localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN),
saveAccessToken: (token) => localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, token),
```

### Почему это плохо
- JWT в localStorage уязвим для XSS-атак
- Нет httpOnly, secure, sameSite флагов (они работают только с cookies)
- При XSS злоумышленник получает полный доступ ко всем токенам
- Нет защиты от CSRF (хотя refresh token в httpOnly cookie решил бы это)

### Рекомендация
- Рассмотреть хранение access token в памяти (переменная в SessionManager)
- Использовать httpOnly cookie для refresh token
- Если localStorage неизбежен — добавить шифрование токена
- Добавить Content Security Policy заголовки

### Приоритет: Medium

---

## 18. Нет нормальной обработки 403 (🟡 Minor)

### Проблема
`session-error-handler.ts` обрабатывает 401 (logout), но для 403 используется PermissionGuard/GuardedRoute. Однако:
- Бэкенд может вернуть 403 на любой запрос, а не только на навигацию
- Нет централизованного обработчика 403 в axios interceptor
- Пользователь увидит стандартную ошибку API, а не AccessDenied

### Рекомендация
- Добавить interceptor для 403, который редиректит на `/access-denied`
- Показывать toast с сообщением о недостатке прав
- Не логировать 403 как ошибку (это нормальное бизнес-поведение)

### Приоритет: Low

---

## 19. Отсутствие type-safe routing (🟠 Major)

### Проблема
Маршруты определены в `routes.ts` как `const ROUTES = { ... } as const`, что даёт type-safe пути. Однако:

- `useNavigate()` и `<Link to={...}>` не используют эти константы последовательно
- В `WorkspaceRouter.tsx` используются строки `'system/*'` вместо `SYSTEM_ROUTES.administrators`
- В `Nav-*` маппингах значения — строки с ручным concatenation
- Тип `RoutePath` определён как `(typeof ROUTES)[keyof typeof ROUTES]`, что даёт union 30+ строк, но не проверяет dynamic segments (`:id`)

### Рекомендация
- Создать типизированную обёртку `navigate(route: RoutePath, params?: Record<string, string>)`
- Добавить `generatePath` helper из react-router-dom для dynamic segments
- Строго соблюдать импорт ROUTES вместо хардкода

### Приоритет: Medium

---

## 20. Нет единого подхода к пагинации (🟡 Minor)

### Проблема
Каждая таблица реализует пагинацию по-своему:
- `SubjectTable.tsx` — `totalPages`, `currentPage` как props, onChange callback
- `CurriculumTable.tsx` — `totalPages`, `currentPage` (0-based vs 1-based confusion)
- `ProgramTable.tsx` — `currentPage + 1` для отображения, `page - 1` для onChange
- `AdministratorTable.tsx` — вообще без пагинации в просмотренных участках

### Рекомендация
- Создать единый `PaginationBar` компонент
- Стандартизировать 0-based vs 1-based страницы (рекомендуется 0-based внутри, 1-based для UI)
- Включить пагинацию в `CrudTable` (см. п.3)

### Приоритет: Low

---

## 21. TranslationKeys as any — type-unsafe (🟡 Minor)

### Проблема
Type `TranslationKeys` определён как `NestedKeyOf<typeof en>`, что даёт union всех возможных ключей. Однако:

- В `SubjectDialog.tsx`: `t(errors.typeId?.message as TranslationKeys)` — приведение типа через `as`, так как zod error message не выводится как TranslationKeys
- `useTranslation.ts` возвращает `string`, а не union type
- Нет autocomplete для всех допустимых ключей (должно работать, но сложно с NestedKeyOf)

### Рекомендация
- Создать type-safe `t` функцию с generic constraint
- Убрать `as TranslationKeys` везде
- Использовать `i18next` с type-safe key extraction (см. п.2)

### Приоритет: Low

---

## 22. Импорт design-system — два паттерна (🟡 Minor)

### Проблема
Дизайн-системные компоненты импортируются двумя способами:
```tsx
// Import from barrel (рекомендуемый)
import { PageHeader, SectionCard, InfoRow, LoadingState, EmptyState } from '../../../shared/design-system';

// Import from direct path
import { PasswordField } from '../../../shared/design-system';
import { MaterialSymbol, tokens } from '../../../shared/design-system';
```

При этом `MaterialSymbol` экспортируется и из `index.ts`, и используется, но `PasswordField` — тоже. Т.е. разницы нет, но стиль не консистентен.

### Рекомендация
- Выбрать единый стиль импорта (только из barrel index.ts)
- Настроить ESLint правило для запрета deep imports из shared/design-system

### Приоритет: Low

---

## 23. Нет единого стандарта для React Query mutation hooks (🟡 Minor)

### Проблема
Mutation hooks определены по-разному:
- `useUsers.ts` — 10 отдельных `useMutation` хуков (useActivateUser, useDeactivateUser, useLockUser, useUnlockUser...)
- `useRoleAssignment.ts` — может быть одним хуком с разными параметрами
- `useAuthMutation.ts` — 5 хуков объединены в одном файле

Нет стандарта: один файл = один mutation hook или один файл = группа связанных mutations.

### Рекомендация
- Стандартизировать: один файл = один use-case (например, `useUserMutations.ts` для всех мутаций пользователя)
- Использовать `mutationKey` для лучшей инвалидации
- Добавить глобальный onError handler для тостов

### Приоритет: Low

---

## 24. Дублирование RBAC проверок в маршрутах и sidebar (🟡 Minor)

### Проблема
RBAC проверки дублируются на двух уровнях:
1. В маршрутах (`PermissionGuard` / `GuardedRoute`)
2. В навигации (sidebar скрывает пункты без permission)

Это правильно (defense in depth), но нет единого источника правды для того, какой permission соответствует какому маршруту. Структура `NAV_SUFFIXES` в `routes.ts` не содержит информации о permissions.

### Рекомендация
- Создать тип `RouteConfig = { path: string; permission?: PermissionCode; element: ReactNode }`
- Использовать единый объект конфигурации маршрутов, который используется и для роутера, и для сайдбара

### Приоритет: Low

---

## 25. Дублирование EducationSystem компонентов (🟠 Major)

### Проблема
Существуют два набора компонентов для Education Systems:
- `src/features/education-system/` — `EducationSystemBootstrap`, `EducationSystemBreadcrumbs`, `EducationSystemLayout`, `EducationSystemSwitcher`, `GuardedEducationSystemRoute`
- `src/features/reference/education-systems/` — `EducationSystemCard`, `EducationSystemStatsHeader`, `EducationSystemStatusChip`, `EducationSystemTable`, `EducationSystemViewDialog`

Это две разные "фичи" для одной и той же сущности, размазанные по разным модулям.

### Рекомендация
- Объединить в единый feature-module `features/education-systems/`
- Bootstrap/Guard логику выделить в shared/

### Приоритет: Medium

---

## 26. Хардкод SubjectTypes/ActivityTypes в формах (🟡 Minor)

### Проблема
`ActivityForm.tsx` содержит:
```tsx
const ACTIVITY_TYPES: { value: ActivityType; labelKey: TranslationKeys }[] = [
  { value: 'QUIZ', labelKey: 'education.activities.typeQuiz' },
  { value: 'MEDIA', labelKey: 'education.activities.typeMedia' },
  { value: 'TASK', labelKey: 'education.activities.typeTask' },
  { value: 'ASSIGNMENT', labelKey: 'education.activities.typeAssignment' },
];
```

Типы активностей должны приходить с бэкенда (как справочник), а не быть захардкожены.

### Рекомендация
- Получать ActivityType через API справочников
- Кэшировать с бесконечным staleTime (lookup-данные)
- Использовать динамический Select с данными из бэкенда

### Приоритет: Low

---

## 27. Нет анимации загрузки страниц (Suspense) (🟡 Minor)

### Проблема
`AppRouter.tsx` использует Suspense только для workspace-роутов. Для остальных маршрутов (profile, account, assessment) Suspense отсутствует.

### Рекомендация
- Добавить Suspense для всех маршрутов
- Использовать `<PageLoader />` из design-system
- Рассмотреть `startTransition` для плавных переходов между страницами

### Приоритет: Low

---

## 28. Не консистентная работа с View/Edit/Create mode (🟡 Minor)

### Проблема
Каждый диалог обрабатывает mode по-своему:
- `SubjectDialog.tsx` — `view/edit/create` через проп `mode: DialogMode`
- `LearningAreaDialog.tsx` — то же, но mode проверяется через `if (isView)`, `if (isEdit)`
- `CurriculumFormDialog.tsx` — только `create/edit` (без view)
- `ProgramDialog.tsx` — только `create/edit`
- `TopicForm.tsx`, `LessonForm.tsx`, `ActivityForm.tsx` — только create

Нет единого Dialog компонента для всех CRUD-сценариев.

### Рекомендация
- В `FormDialog<T>` (п.3) включить поддержку view/edit/create
- mode=view должен выключать все поля, mode=edit — включать, mode=create — чистую форму

### Приоритет: Low

---

## 29. Ручной сброс формы вместо useForm reset (🟡 Minor)

### Проблема
`CreateStaffDialog.tsx` вручную сбрасывает состояние:
```tsx
const handleClose = () => {
  setFirstName('');
  setLastName('');
  setDisplayName('');
  setUsername('');
  setEmail('');
  setPassword('');
  setRole(Role.ADMINISTRATOR);
  setResult(null);
  onClose();
};
```

Вместо использования `useForm` и `reset()`.

### Рекомендация
- Использовать React Hook Form для всех форм, включая CreateStaffDialog
- Никогда не управлять полями вручную через useState (кроме случаев сложных кастомных контролов)

### Приоритет: Low

---

## ИТОГОВАЯ ОЦЕНКА

### Общая оценка архитектуры: **5/10**

### Уровень проекта: **Middle → Strong Middle** (с отдельными элементами Senior)

### Обоснование
Проект демонстрирует понимание хороших практик:

✅ Feature-based структура (хорошо)

✅ Разделение на app/features/shared (хорошо)

✅ SessionManager с конечным автоматом (отлично)

✅ Split Context для auth (отлично)

✅ Zod-валидация (хорошо)

✅ Zustand для клиентского состояния (хорошо)

✅ React Query для серверного (хорошо)

✅ Дизайн-токены (хорошо)

✅ Тесты для SessionManager (~780 строк) (отлично)

Однако присутствуют критические проблемы:

❌ Дублирование RBAC-систем (🔴)

❌ Кастомная i18n вместо i18next (🔴)

❌ Массовое дублирование CRUD-компонентов (🔴)

❌ Mock-данные в production (🔴)

❌ Console.log в production (🟠)

❌ Нет стратегии staleTime (🟠)

❌ Нет Error Boundaries (🟠)

❌ Непоследовательные формы (🟠)

❌ Отсутствие тестового покрытия (🟠)

❌ Хранение JWT в localStorage (🟠)

---

## ROADMAP РЕФАКТОРИНГА

### Quick Wins (1-2 дня)

| # | Задача | Эффект |
|---|--------|--------|
| 1 | Удалить `console.log` из production-кода | Чистота кода |
| 2 | Убрать несуществующие языки из LanguageSwitcher | Честность UX |
| 3 | Удалить мёртвый `SettingsNav.tsx` | - |
| 4 | Добавить staleTime: 30_000 в QueryClient | Снижение запросов |
| 5 | Стандартизировать импорт design-system (barrel) | Консистентность |
| 6 | Удалить HE/DE/FR/ES из LANGUAGE_TO_DICT | - |
| 7 | Заменить ручной сброс формы в CreateStaffDialog на useForm | Качество кода |

### Среднесрочные улучшения (1-2 недели)

| # | Задача | Эффект |
|---|--------|--------|
| 1 | Консолидировать RBAC: удалить `auth/permissions/`, оставить `shared/rbac/` | Единая система |
| 2 | Создать универсальные `CrudTable<T>` и `FormDialog<T>` | Устранение дублирования |
| 3 | Добавить ErrorBoundary на уровне workspace и роутов | Graceful degradation |
| 4 | Заменить mock-данные в workspace'ах на React Query | Реальные данные |
| 5 | Установить i18next + react-i18next, перенести переводы | Lazy loading, namespace |
| 6 | Стандартизировать query key factory | Консистентный кэш |
| 7 | Написать тесты для PermissionGuard/GuardedRoute | Безопасность рефакторинга |
| 8 | Merge EducationSystem модулей | Устранение дублирования |

### Крупные архитектурные изменения (1-2 месяца)

| # | Задача | Эффект |
|---|--------|--------|
| 1 | Внедрить TanStack Router или укрепить type-safe routing | Полная типобезопасность |
| 2 | Внедрить Machine-Driven Navigation (XState) | Предсказуемая навигация |
| 3 | Code splitting каждой страницы внутри workspace | Оптимизация бандла |
| 4 | HTTP-only cookie для refresh token | Безопасность |
| 5 | Module Federation (Micro-Frontend) для workspace | Масштабирование команды |
| 6 | Оптимизировать augmentNavigationTree — кэширование + immer | Производительность |
| 7 | Sentry / логирование ошибок | Мониторинг |
| 8 | E2E тесты (Playwright / Cypress) для критических flow | Качество |

---

*Аудит выполнен на основе анализа 856 файлов исходного кода. Для полного аудита рекомендуется также инструментальный анализ (Lighthouse, Bundle Analyzer, React DevTools Profiler).*
