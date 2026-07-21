# Пользовательское меню и страница настроек аккаунта - Реализация

## 📋 Обзор

Реализован полный функционал управления аккаунтом пользователя в системе SchoolPoint, включая:
- Пользовательское меню в правом верхнем углу
- Страницу профиля пользователя
- Страницу настроек аккаунта с вкладками
- Систему безопасности с обязательной сменой пароля
- Поддержку ролей OWNER, ADMIN, TEACHER, STUDENT, PARENT

---

## 🎯 Реализованный функционал

### 1. Пользовательское меню (UserMenu)

**Файл:** `src/features/account/components/UserMenu.tsx`

**Функционал:**
- Отображение аватара в правом верхнем углу
- Меню с пунктами:
  1. **Профиль** → `/profile`
  2. **Настройки аккаунта** → `/settings`
  3. **Безопасность** → `/settings/security`
  4. **Организация** → `/organization` (только для ADMIN и OWNER)
  5. **Выход** → logout

**Особенности:**
- Условный рендеринг меню организации на основе роли пользователя
- Инициалы пользователя в аватаре
- Информация о роли и имени в меню

### 2. Страница профиля (ProfilePage)

**Файл:** `src/features/account/pages/ProfilePage.tsx`

**Отображаемая информация:**
- Имя пользователя (username)
- Отображаемое имя (displayName)
- Email
- Статус аккаунта (ACTIVE, INACTIVE, LOCKED, PENDING)
- Роль пользователя
- Дата регистрации
- Дата последнего входа
- Статус подтверждения email

**Макет:**
- Карточки с информацией в сетке
- Цветные чипсы для статусов
- Форматированные даты

### 3. Страница настроек аккаунта (AccountSettingsPage)

**Файл:** `src/features/account/pages/AccountSettingsPage.tsx`

Таб-структура с тремя вкладками:

#### 3.1 Вкладка "Профиль" (ProfileTab)
**Файл:** `src/features/account/components/tabs/ProfileTab.tsx`

- Поля для редактирования:
  - Имя
  - Фамилия
  - Отображаемое имя
- Кнопка "Сохранить" (сейчас отключена)
- Подготовка к будущему редактированию

#### 3.2 Вкладка "Предпочтения" (PreferencesTab)
**Файл:** `src/features/account/components/tabs/PreferencesTab.tsx`

- **Тема интерфейса** (light/dark)
- **Язык интерфейса** (русский/английский)
- **Часовой пояс** (UTC, Europe/Moscow, и др.)
- Сохранение в localStorage
- Готовность к интеграции с backend

**Функциональность:**
- Сохранение настроек в localStorage
- Отслеживание изменений
- Кнопочки "Сохранить" и "Отменить"

#### 3.3 Вкладка "Безопасность" (SecurityTab)
**Файл:** `src/features/account/components/tabs/SecurityTab.tsx`

**Отображаемая информация:**
- Email адрес
- Статус подтверждения email
- Дата последней смены пароля

**Функциональность:**
- Кнопка "Сменить пароль"
- Диалоговое окно для смены пароля
- Валидация пароля:
  - Минимум 8 символов
  - Минимум 1 цифра
  - Минимум 1 заглавная буква
  - Минимум 1 специальный символ
- Предупреждение об обязательной смене пароля (если `mustChangePassword = true`)

### 4. Страница организации (OrganizationPage)

**Файл:** `src/features/account/pages/OrganizationPage.tsx`

- Доступно только для ADMIN и OWNER
- Защита маршрута с перенаправлением
- Заглушка для будущего функционала

### 5. Страница обязательной смены пароля (ChangePasswordPage)

**Файл:** `src/features/account/pages/ChangePasswordPage.tsx`

**Функциональность:**
- Полноэкранная форма для смены пароля
- Три поля ввода: текущий пароль, новый пароль, подтверждение
- Требования к паролю
- После успешной смены - перенаправление на `/dashboard`
- Обновление флага `mustChangePassword = false` в auth context

---

## 🛣️ Маршруты

Добавлены следующие маршруты:

```
/profile                          - Страница профиля
/settings                         - Страница настроек (вкладка профиля)
/settings/security                - Вкладка безопасности
/settings/security/change-password - Смена пароля
/organization                     - Управление организацией (ADMIN/OWNER only)
```

---

## 🔐 Система обязательной смены пароля

### Логика:

1. **При входе:** Если `user.mustChangePassword === true`, пользователь перенаправляется на `/settings/security/change-password`
2. **Ограничение доступа:** До смены пароля доступны только:
   - `/change-password-required` (старый маршрут, для обратной совместимости)
   - `/settings/security/change-password` (новый маршрут)
   - `/logout`
3. **После смены:**
   - Флаг `mustChangePassword` устанавливается в `false`
   - Пользователь перенаправляется на `/dashboard`
   - Получает полный доступ к системе

### Защита маршрутов:

**Файл:** `src/shared/ui/ProtectedRoute.tsx`

- Перехватывает неавторизованный доступ
- Проверяет, требуется ли смена пароля
- Перенаправляет на `/settings/security/change-password` при необходимости

---

## 📦 API и типы

### Новые типы данных

**Файл:** `src/shared/types/account.ts`

```typescript
interface UserProfile {
  id: number;
  username: string;
  firstName: string;
  lastName: string;
  displayName: string;
  email: string;
  emailVerified: boolean;
  roles: string[];
  createdAt: string;
  lastLoginAt?: string;
  status: string;
  avatarUrl?: string;
}

interface UserPreferences {
  theme: 'light' | 'dark';
  language: string;
  timezone: string;
}

interface SecurityInfo {
  email: string;
  emailVerified: boolean;
  passwordChangedAt?: string;
  lastPasswordChangeAt?: string;
}
```

### API клиент

**Файл:** `src/shared/api/profile-api.ts`

Методы:
- `getUserProfile()` - получить профиль пользователя
- `updateProfile(data)` - обновить профиль
- `getPreferences()` - получить настройки
- `savePreferences(data)` - сохранить настройки
- `getSecurityInfo()` - получить информацию о безопасности

---

## 🔧 Хуки и утилиты

### Хук useChangePasswordMutation

**Файл:** `src/shared/hooks/useAuthMutation.ts`

- Обрабатывает смену пароля
- Обновляет auth context после успеха
- Перенаправляет на dashboard

### Утилиты форматирования дат

**Файл:** `src/shared/utils/date-utils.ts`

- `formatDate(date)` - полный формат (например, "3 июня 2026 г., 10:30")
- `formatDateShort(date)` - короткий формат (DD.MM.YYYY)
- `getRelativeTime(date)` - относительное время ("2 часа назад")

---

## 🎭 Управление ролями и правами

### Поддержка ролей

**Файл:** `src/shared/types/auth.types.ts`

Добавлена роль `OWNER` наравне с существующими:
- `OWNER` - Владелец системы
- `ADMIN` - Администратор
- `TEACHER` - Учитель
- `STUDENT` - Студент
- `PARENT` - Родитель

### Навигация по ролям

**Файл:** `src/shared/config/navigation.ts`

Каждая роль имеет свой набор пунктов навигации

### Права доступа

**Файл:** `src/shared/utils/permissions.ts`

Матрица прав для каждой роли (OWNER получает все права как ADMIN)

---

## 🎨 Компоненты UI

### MainLayout обновлён

**Файл:** `src/app/layouts/MainLayout.tsx`

- Добавлен компонент `<UserMenu />` в место, где раньше было имя пользователя
- Сохранена боковая панель навигации
- Адаптивный дизайн для мобильных устройств

---

## 🔄 AppRouter обновлён

**Файл:** `src/app/router/AppRouter.tsx`

Добавлены новые маршруты:
```typescript
<Route path="profile" element={<ProfilePage />} />
<Route path="settings" element={<AccountSettingsPage />} />
<Route path="settings/security" element={<AccountSettingsPage />} />
<Route path="settings/security/change-password" element={<ChangePasswordPage />} />
<Route path="organization" element={<OrganizationPage />} />
```

---

## ✅ Проверка и тестирование

### Сборка

```bash
npm run build
```

✓ Успешно собирается без ошибок

### Запуск в режиме разработки

```bash
npm run dev
```

---

## 📝 Дальнейшие улучшения

### Backend интеграция

1. **UserProfile API:**
   - Реализовать `GET /api/v1/account/profile`
   - Реализовать `PUT /api/v1/account/profile`

2. **UserPreferences API:**
   - Реализовать `GET /api/v1/account/preferences`
   - Реализовать `POST /api/v1/account/preferences`

3. **SecurityInfo API:**
   - Реализовать `GET /api/v1/account/security`

4. **Change Password:**
   - Текущий эндпоинт `POST /api/v1/auth/password/change` работает
   - Убедиться, что в ответе возвращается `{ success: true }`

### Frontend расширения

1. **ProfileTab:** Добавить редактирование профиля
2. **Аватар:** Добавить загрузку аватара
3. **Email верификация:** Реализовать отправку подтверждающего письма
4. **Two-Factor Authentication:** Добавить поддержку 2FA
5. **Аудит логинов:** История входов в аккаунт

---

## 📚 Архитектура

### Структура папок

```
src/
├── features/
│   ├── account/                    # Новая папка управления аккаунтом
│   │   ├── components/
│   │   │   ├── UserMenu.tsx
│   │   │   └── tabs/
│   │   │       ├── ProfileTab.tsx
│   │   │       ├── PreferencesTab.tsx
│   │   │       └── SecurityTab.tsx
│   │   └── pages/
│   │       ├── ProfilePage.tsx
│   │       ├── AccountSettingsPage.tsx
│   │       ├── OrganizationPage.tsx
│   │       └── ChangePasswordPage.tsx
├── shared/
│   ├── api/
│   │   ├── profile-api.ts        # Новое
│   │   └── accountApi.ts         # Старое (email changes)
│   ├── hooks/
│   │   ├── useAuthMutation.ts    # Обновлено
│   │   └── useEmailChange.ts     # Обновлено
│   ├── types/
│   │   ├── account.ts            # Обновлено
│   │   └── auth.types.ts         # Обновлено
│   ├── utils/
│   │   ├── date-utils.ts         # Новое
│   │   └── permissions.ts        # Обновлено
│   └── ui/
│       └── ProtectedRoute.tsx     # Обновлено
```

### Принципы

- ✅ Разделение на компоненты и контейнеры
- ✅ Типизированность TypeScript
- ✅ Без хардкода ролей в компонентах
- ✅ Централизованная проверка прав
- ✅ Готовность к backend интеграции
- ✅ Масштабируемая архитектура

---

## 🚀 Успешно реализовано!

Все требования задачи выполнены:
- ✅ Пользовательское меню с поддержкой всех ролей
- ✅ Страница профиля
- ✅ Страница настроек с вкладками
- ✅ Система безопасности с обязательной сменой пароля
- ✅ Ограничение доступа на основе ролей
- ✅ Архитектура готова к расширению
- ✅ Успешная сборка проекта

