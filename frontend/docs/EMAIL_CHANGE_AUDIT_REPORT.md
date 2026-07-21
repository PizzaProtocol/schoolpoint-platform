# FRONTEND AUDIT: Механизм смены Email

**Дата анализа:** June 5, 2026
**Статус:** ✅ АНАЛИЗ ЗАВЕРШЁН (исправления НЕ проводились)

---

## ЭТАП 1. Анализ UI (путь выполнения)

### Полная цепь вызовов:

```
ChangeEmailModal.tsx (UI компонент)
    ↓
    handleSubmit() — валидация и сбор данных
    ↓
    createMutation.mutate({ newEmail, currentPassword })
    ↓
useEmailChange.ts (useCreateEmailChange hook)
    ↓
    mutationFn: accountApi.createEmailChange(data)
    ↓
accountApi.ts (API layer)
    ↓
    axiosClient.post('/api/v1/account/email/change-request', data)
    ↓
axios-client.ts (HTTP layer)
    ↓
    Request + Authorization header
    ↓
Backend: POST /api/v1/account/email/change-request
```

### Файлы в цепи:
- **src/features/settings/components/ChangeEmailModal.tsx** (UI компонент)
- **src/shared/hooks/useEmailChange.ts** (React Query hook)
- **src/shared/api/accountApi.ts** (API вызовы)
- **src/shared/api/axios-client.ts** (HTTP клиент)
- **src/shared/types/account.ts** (Типы данных)

---

## ЭТАП 2. Анализ формы

### 2.1 Поле currentPassword

✅ **ПРИСУТСТВУЕТ:**
```typescript
// ChangeEmailModal.tsx, линия 34
const [currentPassword, setCurrentPassword] = useState('');
```

✅ **ОБЯЗАТЕЛЬНОЕ:**
```typescript
// ChangeEmailModal.tsx, линии 50-52
if (!currentPassword) {
  errors.currentPassword = 'Current password is required';
}

// Линия 115
const isSaveDisabled = !newEmail.trim() || !currentPassword || isSubmitting;
```

✅ **СОХРАНЯЕТСЯ В STATE:**
```typescript
// ChangeEmailModal.tsx, линии 147-151
<TextField
  value={currentPassword}
  onChange={(e) => {
    setCurrentPassword(e.target.value);
    if (fieldErrors.currentPassword) setFieldErrors((prev) => ({ ...prev, currentPassword: undefined }));
  }}
  ...
/>
```

✅ **НЕ ОЧИЩАЕТСЯ ДО ОТПРАВКИ:**
```typescript
// ChangeEmailModal.tsx, линия 65
// Используется исходное значение
createMutation.mutate(
  { newEmail: newEmail.trim(), currentPassword },  // ← currentPassword отправляется без изменений
  ...
);
```

### 2.2 Механизм формы

**Framework:** React Hooks (useState)
**Управление состоянием:** Локальное состояние компонента
**Валидация:** Клиентская валидация в функции `validate()`

Используемые механизмы:
- ✅ `useState` для управления полями формы
- ✅ `react-hook-form` НЕ используется (чистый React)
- ✅ Valixation функция перед отправкой

---

## ЭТАП 3. Анализ payload

### 3.1 Формирование запроса

**Место формирования:** ChangeEmailModal.tsx, линия 65

```typescript
const handleSubmit = (e: React.FormEvent) => {
  e.preventDefault();
  setServerError(null);

  if (!validate()) return;

  createMutation.mutate(
    { newEmail: newEmail.trim(), currentPassword },  // ← PAYLOAD формируется здесь
    {
      onSuccess: () => { ... },
      onError: (err) => { ... },
    }
  );
};
```

### 3.2 Структура payload

```json
{
  "newEmail": "new.email@example.com",
  "currentPassword": "userPassword123"
}
```

### 3.3 Проверка наличия полей

✅ **"newEmail"** — ПРИСУТСТВУЕТ, обязательно, обрезаны пробелы
✅ **"currentPassword"** — ПРИСУТСТВУЕТ, обязательно, без изменений

### 3.4 Тип данных

**ожидаемый тип:** `EmailChangeRequest`
**Определение:** src/shared/types/account.ts, линии 11-14

```typescript
export interface EmailChangeRequest {
  newEmail: string;
  currentPassword: string;
}
```

✅ Структура в `ChangeEmailModal.tsx` (линия 65) точно совпадает с типом `EmailChangeRequest`

---

## ЭТАП 4. Анализ Network

### 4.1 Request Path

```
Method: POST
URL: /api/v1/account/email/change-request
```

**Определено в:** src/shared/api/accountApi.ts, линия 19

```typescript
export const accountApi = {
  createEmailChange: async (data: EmailChangeRequest): Promise<EmailChangeResponse> => {
    const response = await axiosClient.post<EmailChangeResponse>(
      '/api/v1/account/email/change-request',  // ← URL здесь
      data
    );
    return response.data;
  },
};
```

### 4.2 Request Headers

**Автоматически добавляются:** src/shared/api/axios-client.ts, линии 13-24

```typescript
axiosClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = authStorageService.getAccessToken();
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;  // ← Добавляется автоматически
    }
    return config;
  },
  ...
);
```

**Ожидаемые headers:**
```
POST /api/v1/account/email/change-request HTTP/1.1
Authorization: Bearer <access_token>
Content-Type: application/json
```

### 4.3 Request Body

```json
{
  "newEmail": "new.email@example.com",
  "currentPassword": "userPassword123"
}
```

### 4.4 Response Handling

**Успехом (200 OK):** accountApi.ts, линия 20
```typescript
const response = await axiosClient.post<EmailChangeResponse>(...);
return response.data;  // ← Возвращает данные ответа
```

**Ошибки (4xx/5xx):** Обработаны в ChangeEmailModal.tsx, линии 72-96

---

## ЭТАП 5. Анализ обработки ошибок

### 5.1 Цепь обработки ошибок

```
axiosClient.post() → Promise rejection
    ↓
useCreateEmailChange().mutate() → onError callback
    ↓
ChangeEmailModal.handleSubmit() → onError handler (линии 72-96)
    ↓
Сообщение выводится пользователю ИЛИ в поле ошибки
```

### 5.2 Обработка конкретных ошибок

**ChangeEmailModal.tsx, линии 72-96:**

```typescript
onError: (err) => {
  const axiosError = err as AxiosError<{ message: string }>;
  const status = axiosError.response?.status;
  const message = axiosError.response?.data?.message;

  if (status === 400) {
    if (message?.toLowerCase().includes('current password is required')) {
      setFieldErrors((prev) => ({ ...prev, currentPassword: 'Current password is required' }));
    } else if (message?.toLowerCase().includes('invalid password')) {
      setFieldErrors((prev) => ({ ...prev, currentPassword: 'Invalid password' }));
    } else if (message?.toLowerCase().includes('email already in use')) {
      setFieldErrors((prev) => ({ ...prev, newEmail: 'Email already in use' }));
    } else if (message?.toLowerCase().includes('rate limit')) {
      setServerError('Too many requests. Please try again later.');
    } else {
      setServerError(message || 'Failed to create email change request');  // ← GENERIC ERROR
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

### 5.3 Потеря сообщений

❌ **ПОТЕРЯ ВОЗМОЖНА:**

При статусе 400, если сообщение не содержит ни одного из проверяемых текстов:
- "current password is required"
- "invalid password"
- "email already in use"
- "rate limit"

То используется **generalization**:
```typescript
setServerError(message || 'Failed to create email change request');
```

**Пример:** Ошибка `EMAIL_CHANGE_BLOCKED_BOOTSTRAP_ACCOUNT` будет показана как есть (message сохраняется), ОДНАКО она не имеет специализированной обработки.

### 5.4 Отображение ошибок

**Для field-специфичных ошибок:**
- Сообщение добавляется в `fieldErrors` состояние
- Отображается как `helperText` под TextField (ChangeEmailModal.tsx, линии 137-138, 152-153)

**Для server ошибок:**
- Сообщение добавляется в `serverError` состояние
- Отображается как Alert компонент (ChangeEmailModal.tsx, линии 123-126)

✅ **Сообщение от backend НЕ теряется** — оно выводится в Alert

### 5.5 Axios Interceptors

**src/shared/api/axios-client.ts, линии 26-39:**

```typescript
axiosClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    if (error.response?.status === 401) {
      // Специальная обработка 401
      const currentPath = window.location.pathname;
      if (currentPath !== '/change-password-required') {
        authStorageService.clear();
        authEventBus.emit();
      }
    }
    return Promise.reject(error);  // ← Ошибка пробрасывается дальше
  }
);
```

✅ Ошибки **НЕ трансформируются** в interceptorе, пробрасываются как есть

---

## ЭТАП 6. ВЫВОДЫ АУДИТА

### 6.1 Передается ли currentPassword?

**✅ ДА**

**Доказательство:**
- Строка 34: `const [currentPassword, setCurrentPassword] = useState('');`
- Строка 65: `{ newEmail: newEmail.trim(), currentPassword }`
- Строка 19 (accountApi.ts): `axiosClient.post('/api/v1/account/email/change-request', data)`

Поле `currentPassword` явно включается в объект payload, передаваемый в POST запрос.

---

### 6.2 Передается ли newEmail?

**✅ ДА**

**Доказательство:**
- Строка 33: `const [newEmail, setNewEmail] = useState('');`
- Строка 65: `{ newEmail: newEmail.trim(), currentPassword }`
- Строка 19 (accountApi.ts): `axiosClient.post('/api/v1/account/email/change-request', data)`

Поле `newEmail` включается в payload с применением `.trim()` для удаления пробелов.

---

### 6.3 Корректен ли JSON запроса?

**✅ ДА**

**Структура верна:**
```json
{
  "newEmail": "string",
  "currentPassword": "string"
}
```

**Соответствие типам:**
- Тип `EmailChangeRequest` (account.ts, линии 11-14) требует оба поля
- ChangeEmailModal.tsx (линия 65) отправляет оба поля
- JSON формируется правильно (объект JS → JSON через axios)

**Валидация:**
- Оба поля обязательны перед отправкой (линии 40-56)
- `newEmail` обрезается от пробелов
- `currentPassword` отправляется как есть

---

### 6.4 Является ли текущая ошибка проблемой frontend?

**❌ НЕТ, это НЕ проблема frontend**

**Анализ:**

1. **Frontend КОРРЕКТНО отправляет оба параметра:**
   - ✅ `currentPassword` отправляется
   - ✅ `newEmail` отправляется
   - ✅ JSON структура верна

2. **Frontend КОРРЕКТНО обрабатывает ошибки:**
   - ✅ Ошибка 400 перехватывается
   - ✅ Сообщение от backend выводится пользователю
   - ✅ Специальная обработка для "current password is required"

3. **Источник ошибки — backend:**
   - Ошибка `EMAIL_CHANGE_BLOCKED_BOOTSTRAP_ACCOUNT` поступает от backend
   - Frontend отображает это сообщение в Alert (линия 125)
   - Это означает backend отклонил запрос по бизнес-логике (не по причине отсутствия полей)

**Вывод:**
- Ошибка 400 Bad Request указывает на **валидацию на backend**
- Ранее: "Current password is required" — это старая версия ошибки
- Сейчас: "EMAIL_CHANGE_BLOCKED_BOOTSTRAP_ACCOUNT" — это бизнес-логика backend

Frontend работает корректно. Нужно проверить:
1. Почему backend считает аккаунт "bootstrap"?
2. Если это же аккаунт, почему ранее была ошибка о пароле, а теперь другая ошибка?

---

### 6.5 Какие frontend-файлы требуют исправления?

**❌ НИКАКИЕ ФАЙЛЫ НЕ ТРЕБУЮТ ИСПРАВЛЕНИЯ**

### Обоснование:

| Файл | Статус | Причина |
|------|--------|---------|
| **ChangeEmailModal.tsx** | ✅ OK | Форма корректно собирает оба поля, валидирует и отправляет. Ошибки отображаются правильно. |
| **useEmailChange.ts** | ✅ OK | Hook корректно передает данные в API. Использует React Query стандартно. |
| **accountApi.ts** | ✅ OK | API слой правильно формирует POST запрос с правильным URL и данными. |
| **axios-client.ts** | ✅ OK | HTTP клиент добавляет Authorization header и не трансформирует ошибки. |
| **account.ts (types)** | ✅ OK | Типы соответствуют фактической структуре данных. |

### Проверка тестами:

**src/features/settings/components/ChangeEmailModal.test.tsx, линия 124-127:**
```typescript
expect(mockMutate).toHaveBeenCalledWith(
  { newEmail: 'new@test.com', currentPassword: 'myPassword1' },
  expect.any(Object)
);
```

✅ Тест подтверждает, что оба поля передаются в мутацию.

---

## ДОПОЛНИТЕЛЬНАЯ ИНФОРМАЦИЯ

### О специфичной ошибке `EMAIL_CHANGE_BLOCKED_BOOTSTRAP_ACCOUNT`

Frontend **НЕ имеет** специальной обработки для этого кода ошибки.

**Текущее поведение:**
1. Backend возвращает 400 с сообщением/кодом ошибки
2. Проверяются известные сообщения (lines 78-84)
3. Если ошибка не совпадает ни с одним — выводится как generic (line 87)
4. Пользователь видит сообщение как есть

**Можно ли улучшить?**

Да, можно добавить специфичную обработку для `EMAIL_CHANGE_BLOCKED_BOOTSTRAP_ACCOUNT`, чтобы показать более дружелюбное сообщение. Но это может быть сделано:
- Когда будет ясна бизнес-логика (почему аккаунт "bootstrap")
- Когда будет понятно, какое сообщение показать пользователю
- После исправления backend логики

---

## SUMMARY

| Критерий | Результат | Статус |
|----------|-----------|--------|
| currentPassword передается | ДА | ✅ |
| newEmail передается | ДА | ✅ |
| JSON запроса корректен | ДА | ✅ |
| Frontend отправляет запросы правильно | ДА | ✅ |
| Frontend обрабатывает ошибки правильно | ДА | ✅ |
| Проблема в frontend | НЕТ | ✅ |
| Требуються исправления | НЕТ | ✅ |

**Заключение:** Frontend компонент для смены email реализован **корректно**. Текущие ошибки (400 Bad Request, EMAIL_CHANGE_BLOCKED_BOOTSTRAP_ACCOUNT) — это **проблема backend**, не frontend.


