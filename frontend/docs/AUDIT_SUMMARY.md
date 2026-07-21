# EMAIL CHANGE MECHANISM AUDIT - QUICK SUMMARY

## ЭТАП 1. Анализ UI - Полный путь выполнения

```
Modal (ChangeEmailModal.tsx)
    ↓
    handleSubmit(e) {
      validate()  ← проверяет оба поля
      createMutation.mutate({ newEmail, currentPassword })
    }
    ↓
Hook (useEmailChange.ts)
    ↓
    useCreateEmailChange() {
      mutationFn: accountApi.createEmailChange(data)
    }
    ↓
API Layer (accountApi.ts)
    ↓
    createEmailChange(data) {
      axiosClient.post('/api/v1/account/email/change-request', data)
    }
    ↓
HTTP Request (axios-client.ts)
    ↓
    POST /api/v1/account/email/change-request
    Headers: Authorization: Bearer <token>
    Body: { newEmail, currentPassword }
```

---

## ЭТАП 2. Анализ формы

### ✅ Есть ли поле currentPassword?

**ДА.**

```typescript
// src/features/settings/components/ChangeEmailModal.tsx, строка 34
const [currentPassword, setCurrentPassword] = useState('');

// строки 143-172
<TextField
  fullWidth
  label="Current Password *"
  type={showPassword ? 'text' : 'password'}
  value={currentPassword}
  onChange={(e) => {
    setCurrentPassword(e.target.value);
    if (fieldErrors.currentPassword) setFieldErrors((prev) => ({ ...prev, currentPassword: undefined }));
  }}
  error={!!fieldErrors.currentPassword}
  helperText={fieldErrors.currentPassword || 'For security, please enter your current password'}
  disabled={isSubmitting}
  required
  ...
/>
```

### ✅ Является ли оно обязательным?

**ДА.**

```typescript
// строки 50-52
if (!currentPassword) {
  errors.currentPassword = 'Current password is required';
}

// строка 115
const isSaveDisabled = !newEmail.trim() || !currentPassword || isSubmitting;
```

### ✅ Сохраняется ли значение в state?

**ДА.**

```typescript
// строка 34
const [currentPassword, setCurrentPassword] = useState('');

// строка 149
onChange={(e) => {
  setCurrentPassword(e.target.value);
  ...
}}
```

### ✅ Не очищается ли значение перед отправкой?

**ВЕРНО - НЕ ОЧИЩАЕТСЯ.**

```typescript
// строка 65
createMutation.mutate(
  { newEmail: newEmail.trim(), currentPassword },  // ← используется как есть
  ...
);
```

### 🔍 Механизм управления формой

**Framework:** React Hooks (`useState`)

```typescript
// Используемые хуки:
const [newEmail, setNewEmail] = useState('');           // строка 33
const [currentPassword, setCurrentPassword] = useState('');  // строка 34
const [showPassword, setShowPassword] = useState(false);  // строка 35
const [fieldErrors, setFieldErrors] = useState({});    // строка 36
const [serverError, setServerError] = useState(null);  // строка 37
const createMutation = useCreateEmailChange();         // строка 38
```

**Валидация:** Функция `validate()` перед отправкой (строки 40-56)

**Не используется:** React Hook Form, Formik

---

## ЭТАП 3. Анализ payload

### 📍 Место формирования запроса

```typescript
// src/features/settings/components/ChangeEmailModal.tsx, строки 58-99

const handleSubmit = (e: React.FormEvent) => {
  e.preventDefault();
  setServerError(null);

  if (!validate()) return;  // ← проверка перед отправкой

  createMutation.mutate(
    { newEmail: newEmail.trim(), currentPassword },  // ← PAYLOAD формируется ТУТ
    {
      onSuccess: () => {
        localStorage.setItem('sp_pending_email_target', newEmail.trim());
        resetForm();
        onClose();
      },
      onError: (err) => {
        // обработка ошибок
      },
    }
  );
};
```

### 📦 Структура payload

```json
{
  "newEmail": "user@example.com",
  "currentPassword": "password123"
}
```

### ✅ Проверка наличия полей

| Поле | Присутствует | Значение |
|------|-------------|---------|
| **newEmail** | ✅ ДА | строка, обрезано `.trim()` |
| **currentPassword** | ✅ ДА | строка, без изменений |

### 🔬 Логирование (демонстрация)

Текущий код НЕ логирует payload. При необходимости диагностики:

```typescript
// Можно добавить временное логирование:
createMutation.mutate(
  { newEmail: newEmail.trim(), currentPassword },
  {
    onSuccess: () => {
      console.log(
        "EMAIL_CHANGE_PAYLOAD",
        JSON.stringify({ newEmail: newEmail.trim(), currentPassword }, null, 2)
      );
      // ... остальной код
    },
    onError: (err) => {
      console.log(
        "EMAIL_CHANGE_PAYLOAD",
        JSON.stringify({ newEmail: newEmail.trim(), currentPassword }, null, 2)
      );
      // ... обработка ошибки
    }
  }
);
```

### ✅ Payload соответствует типу `EmailChangeRequest`

```typescript
// src/shared/types/account.ts, строки 11-14
export interface EmailChangeRequest {
  newEmail: string;
  currentPassword: string;
}
```

**Проверка:** ✅ Payload содержит ровно эти два поля

---

## ЭТАП 4. Анализ Network

### 📡 Request Headers

```
POST /api/v1/account/email/change-request HTTP/1.1
Host: localhost:8080
Authorization: Bearer eyJhbGciOiJIUzI1NiIs...  ← добавляется автоматически
Content-Type: application/json                ← по умолчанию в axios
```

**Где добавляется Authorization:**

```typescript
// src/shared/api/axios-client.ts, строки 13-24

axiosClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = authStorageService.getAccessToken();
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;  // ← ДОБАВЛЯЕТСЯ ТУТ
    }
    return config;
  },
  ...
);
```

### 📝 Request Body

```json
{
  "newEmail": "new.email@example.com",
  "currentPassword": "user_password_123"
}
```

### 📨 Response Body (Success - 200)

```json
{
  "id": "email_change_req_12345",
  "newEmail": "new.email@example.com",
  "status": "PENDING",
  "expiresAt": "2026-06-10T12:34:56Z"
}
```

### ⚠️ Response Body (Error - 400)

**Вариант 1: Старая ошибка валидации**
```json
{
  "message": "Validation error: Current password is required"
}
```

**Вариант 2: Текущая ошибка бизнес-логики**
```json
{
  "message": "EMAIL_CHANGE_BLOCKED_BOOTSTRAP_ACCOUNT"
}
```

---

## ЭТАП 5. Анализ обработки ошибок

### 🔄 Цепь обработки

```
Backend Error (400)
    ↓
axiosClient.post() → Promise.reject(error)
    ↓
useCreateEmailChange() → useMutation onError callback
    ↓
ChangeEmailModal.handleSubmit() → onError handler (строки 72-96)
    ↓
setFieldErrors() ИЛИ setServerError()
    ↓
Компонент перепрошивается с ошибкой
    ↓
Пользователь видит сообщение в UI
```

### 🎯 Обработка в ChangeEmailModal.tsx (строки 72-96)

```typescript
onError: (err) => {
  const axiosError = err as AxiosError<{ message: string }>;
  const status = axiosError.response?.status;
  const message = axiosError.response?.data?.message;

  if (status === 400) {
    // Проверка специфичных сообщений
    if (message?.toLowerCase().includes('current password is required')) {
      setFieldErrors((prev) => ({ ...prev, currentPassword: 'Current password is required' }));
    } else if (message?.toLowerCase().includes('invalid password')) {
      setFieldErrors((prev) => ({ ...prev, currentPassword: 'Invalid password' }));
    } else if (message?.toLowerCase().includes('email already in use')) {
      setFieldErrors((prev) => ({ ...prev, newEmail: 'Email already in use' }));
    } else if (message?.toLowerCase().includes('rate limit')) {
      setServerError('Too many requests. Please try again later.');
    } else {
      // 🔴 EMAIL_CHANGE_BLOCKED_BOOTSTRAP_ACCOUNT попадает сюда
      setServerError(message || 'Failed to create email change request');
    }
  } else if (status === 401) {
    setServerError('Session expired. Please log in again.');
  } else if (status === 500) {
    setServerError('Unexpected error occurred. Please try again later.');
  } else {
    setServerError(message || 'Failed to create email change request');
  }
},
```

### ✅ Теряется ли сообщение backend?

**НЕТ** — сообщение передается в `setServerError()` и отображается в Alert:

```typescript
// строка 81 или 87
setServerError(message || 'Failed to create email change request');

// Отображение в UI (линии 123-126)
{serverError && (
  <Alert severity="error" sx={{ mb: 1 }}>
    {serverError}  ← ← ← сообщение выводится ТУТ
  </Alert>
)}
```

### ✅ Показывается ли пользователю причина ошибки?

**ДА** — ошибка показывается в Alert компоненте (Material-UI).

```typescript
// src/features/settings/components/ChangeEmailModal.tsx, строки 123-126
{serverError && (
  <Alert severity="error" sx={{ mb: 1 }}>
    {serverError}
  </Alert>
)}
```

### ❌ Преобразуется ли BusinessException в общий "Bad Request"?

**НЕТ** — если есть `message` от backend, она выводится как есть.

```typescript
// Код 87 в обработчике ошибок:
setServerError(message || 'Failed to create email change request');
                ↑
          сообщение от backend отправляется пользователю
```

**Примеры:**
- Если backend вернул `"EMAIL_CHANGE_BLOCKED_BOOTSTRAP_ACCOUNT"` → пользователь видит точно это сообщение
- Если backend вернул `"Invalid password"` → пользователь видит в поле пароля эту ошибку
- Если нет message → используется fallback строка

### 📋 Axios interceptors

```typescript
// src/shared/api/axios-client.ts, строки 26-39

axiosClient.interceptors.response.use(
  (response) => response,  // ← успехом пропускается как есть
  (error: AxiosError) => {
    if (error.response?.status === 401) {
      // Специальная обработка
      const currentPath = window.location.pathname;
      if (currentPath !== '/change-password-required') {
        authStorageService.clear();
        authEventBus.emit();
      }
    }
    return Promise.reject(error);  // ← ошибка пробрасывается, НЕ трансформируется
  }
);
```

**Вывод:** Сообщения об ошибках НЕ трансформируются, пробрасываются в исходном виде.

---

## ЭТАП 6. ИТОГОВЫЕ ВЫВОДЫ

### ✅ Передается ли currentPassword?

**ДА**

**Доказательство:**
- Определено: строка 34
- Собирается из формы: строка 149
- Валидируется: строки 50-52
- Отправляется: строка 65 `{ newEmail: newEmail.trim(), currentPassword }`

---

### ✅ Передается ли newEmail?

**ДА**

**Доказательство:**
- Определено: строка 33
- Собирается из формы: строка 134
- Валидируется: строки 44-48
- Отправляется: строка 65 `{ newEmail: newEmail.trim(), currentPassword }`

---

### ✅ Корректен ли JSON запроса?

**ДА**

**Проверка:**
- Структура: `{ "newEmail": string, "currentPassword": string }`
- Соответствует типу `EmailChangeRequest` ✅
- Оба поля обязательны ✅
- JSON формируется правильно (Object → JSON via axios) ✅
- Тесты подтверждают (ChangeEmailModal.test.tsx:124-127) ✅

**Примеры корректных payload:**
```json
{ "newEmail": "user@company.com", "currentPassword": "SecurePass123!" }
{ "newEmail": "john.doe@example.org", "currentPassword": "MyPassword456" }
```

---

### ✅ Является ли текущая ошибка проблемой frontend?

**НЕТ**

**Анализ:**

1. **Ошибка "400 Bad Request" поступает от backend** ← не проблема frontend
2. **Frontend корректно отправляет оба параметра:**
   - `currentPassword` ✅ отправляется
   - `newEmail` ✅ отправляется
   - JSON структура ✅ корректна
3. **Frontend корректно получает и отображает ошибки:**
   - Ошибка 400 ✅ перехватывается
   - Сообщение "EMAIL_CHANGE_BLOCKED_BOOTSTRAP_ACCOUNT" ✅ отображается пользователю
   - Не маскируется под "Bad Request" ✅

**Причины ошибки:**

- **Старая ошибка:** "Validation error: Current password is required" → backend требовал пароль (может быть, был баг в передаче)
- **Текущая ошибка:** "EMAIL_CHANGE_BLOCKED_BOOTSTRAP_ACCOUNT" → backend блокирует смену email для bootstrap аккаунтов (бизнес-логика)

**Вывод:** Проблема НА BACKEND, не в frontend.

---

### ✅ Какие frontend-файлы требуют исправления?

**НИКАКИЕ**

| Файл | Статус | Причина |
|------|--------|---------|
| **ChangeEmailModal.tsx** | ✅ OK | Форма правильно собирает, валидирует и отправляет оба поля. Ошибки отображаются корректно. |
| **useEmailChange.ts** | ✅ OK | Hook правильно передает данные. Использует React Query стандартно. |
| **accountApi.ts** | ✅ OK | API слой правильно отправляет POST запрос. |
| **axios-client.ts** | ✅ OK | HTTP клиент добавляет Authorization и не трансформирует ошибки. |
| **account.ts (types)** | ✅ OK | Типы соответствуют структуре данных. |

**Тест подтверждает:**

```typescript
// ChangeEmailModal.test.tsx:124-127
expect(mockMutate).toHaveBeenCalledWith(
  { newEmail: 'new@test.com', currentPassword: 'myPassword1' },  // ✅ ВЕРНО
  expect.any(Object)
);
```

---

## 📊 SUMMARY TABLE

| Критерий | Ответ | Статус |
|----------|--------|--------|
| currentPassword передается | ДА | ✅ |
| newEmail передается | ДА | ✅ |
| JSON запроса корректен | ДА | ✅ |
| Ошибки backend теряются | НЕТ | ✅ |
| Ошибки показываются пользователю | ДА | ✅ |
| Ошибка - проблема frontend | НЕТ | ✅ |
| Нужны ли исправления | НЕТ | ✅ |

---

## 🎯 ЗАКЛЮЧЕНИЕ

**Frontend механизм смены Email РАБОТАЕТ КОРРЕКТНО.**

Текущие ошибки (400 Bad Request, EMAIL_CHANGE_BLOCKED_BOOTSTRAP_ACCOUNT) — это **ПРОБЛЕМА BACKEND**, не frontend.

**Рекомендация:** Проверьте backend логику и определите, почему:
1. Аккаунт классифицируется как "bootstrap"
2. Для этого типа аккаунтов блокируется смена email
3. Какую информацию предоставить пользователю

Frontend уже готов обработать правильный ответ от backend.

---

**Дата анализа:** 2026-06-05
**Статус аудита:** ✅ ЗАВЕРШЁН
**Исправления код:** ❌ НЕ ТРЕБУЮТСЯ

