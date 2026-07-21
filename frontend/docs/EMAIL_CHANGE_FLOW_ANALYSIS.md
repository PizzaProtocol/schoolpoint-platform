# EMAIL_CHANGE_FLOW_DIAGRAM & RECOMMENDATIONS

## 1. ПОЛНАЯ ДИАГРАММА ПОТОКА DATA

```
┌─────────────────────────────────────────────────────────────────────┐
│                     ChangeEmailModal.tsx                            │
│                                                                     │
│  const [newEmail, setNewEmail] = useState('')                       │
│  const [currentPassword, setCurrentPassword] = useState('')         │
│                                                                     │
│  handleSubmit():                                                    │
│  ├─ validate() === true ✓                                           │
│  └─ createMutation.mutate({                                         │
│     ├─ newEmail: 'user@new.com'                                     │
│     └─ currentPassword: '••••••••'                                   │
│     })                                                              │
└─────────────────────────────┬───────────────────────────────────────┘
                              │
                              ↓
┌─────────────────────────────────────────────────────────────────────┐
│                   useEmailChange.ts                                 │
│                                                                     │
│  useCreateEmailChange():                                            │
│  ├─ useMutation({                                                   │
│  │  ├─ mutationFn: (data) =>                                        │
│  │  │  └─ accountApi.createEmailChange(data)                        │
│  │  ├─ onSuccess: invalidateQueries                                 │
│  │  └─ onError: [handled in component]                              │
│  └─ })                                                              │
└─────────────────────────────┬───────────────────────────────────────┘
                              │
                              ↓
┌─────────────────────────────────────────────────────────────────────┐
│                    accountApi.ts                                    │
│                                                                     │
│  createEmailChange(data: EmailChangeRequest):                       │
│  └─ axiosClient.post(                                               │
│     '/api/v1/account/email/change-request',                        │
│     {                                                               │
│       newEmail: 'user@new.com',                                    │
│       currentPassword: '••••••••'                                   │
│     }                                                               │
│     )                                                               │
└─────────────────────────────┬───────────────────────────────────────┘
                              │
                              ↓
┌─────────────────────────────────────────────────────────────────────┐
│                  axios-client.ts                                    │
│                                                                     │
│  Request Interceptor:                                              │
│  ├─ Add Authorization: Bearer <token>                               │
│  └─ Content-Type: application/json (default)                        │
│                                                                     │
│  HTTP Request:                                                      │
│  ├─ Method: POST                                                    │
│  ├─ URL: http://backend:8080/api/v1/account/email/change-request   │
│  ├─ Headers:                                                        │
│  │  ├─ Authorization: Bearer eyJhbGc...                            │
│  │  └─ Content-Type: application/json                               │
│  └─ Body: {"newEmail":"user@new.com","currentPassword":"••••••"}   │
│                                                                     │
│  Response Interceptor:                                              │
│  └─ Pass through or reject                                          │
└─────────────────────────────┬───────────────────────────────────────┘
                              │
                ┌─────────────┴──────────────┐
                │                           │
                ↓ (200 OK)                   ↓ (400/401/500)
                │                           │
   ┌────────────────────┐      ┌────────────────────────────┐
   │ Success           │      │ Error Handler             │
   │                  │      │                           │
   │ response.data    │      │ onError(axiosError)       │
   │                  │      │ ├─ status = 400          │
   │ Email Change     │      │ ├─ message = "..."       │
   │ Request Created  │      │ └─ Check message:        │
   │                  │      │    ├─ "password..."      │
   │ Query Invalidate │      │    ├─ "email in use..."  │
   │ └─ email-change  │      │    ├─ "rate limit..."    │
   │ └─ user-me       │      │    └─ else: generic      │
   └────────────────────┘      └────────────────────────────┘
                │                           │
                └─────────────┬─────────────┘
                              │
                              ↓
                ┌──────────────────────────┐
                │  ChangeEmailModal UI     │
                │                         │
                │  Show:                  │
                │  - Success → onClose()  │
                │  - Error → Alert        │
                │  - Field errors or      │
                │    Server error         │
                └──────────────────────────┘
```

---

## 2. DATA STRUCTURE AT EACH STAGE

### Stage 1: ChangeEmailModal Component
```typescript
{
  newEmail: "john.doe.new@company.com",        // Type: string
  currentPassword: "SecurePassword123!",       // Type: string
  showPassword: false,                          // Internal UI state
  fieldErrors: {                                // Validation errors
    newEmail?: string,
    currentPassword?: string
  },
  serverError: null | string                   // Server error message
}
```

### Stage 2: React Query Mutation
```typescript
// Input
data: EmailChangeRequest = {
  newEmail: "john.doe.new@company.com",
  currentPassword: "SecurePassword123!"
}

// Output on Success
response: EmailChangeResponse = {
  id: "req_123abc",
  newEmail: "john.doe.new@company.com",
  status: "PENDING",
  expiresAt: "2026-06-10T12:34:56Z"
}

// Output on Error
error: AxiosError<{ message: string }> = {
  response: {
    status: 400,
    data: {
      message: "EMAIL_CHANGE_BLOCKED_BOOTSTRAP_ACCOUNT"
              or "Invalid password"
              or "Email already in use"
    }
  }
}
```

### Stage 3: HTTP Request/Response

```
REQUEST                                 RESPONSE
─────────────────────────────────────  ─────────────────────────────
POST /api/v1/account/...               HTTP/1.1 200 OK
Authorization: Bearer <token>          Content-Type: application/json
Content-Type: application/json
                                       {
{"newEmail":"...",                       "id": "req_123",
 "currentPassword":"..."}                "newEmail": "...",
                                       "status": "PENDING",
                                       "expiresAt": "..."
                                     }

─────────────────────────────────────────────────────────────────────

REQUEST                                 RESPONSE
─────────────────────────────────────  ─────────────────────────────
                                       HTTP/1.1 400 Bad Request
                                       Content-Type: application/json

                                       {
                                         "message": "EMAIL_CHANGE_BLOCKED_..."
                                       }
```

---

## 3. CRITICAL CODE SECTIONS

### A. Form Data Collection (✅ CORRECT)

**File:** `ChangeEmailModal.tsx:33-34`
```typescript
const [newEmail, setNewEmail] = useState('');
const [currentPassword, setCurrentPassword] = useState('');
```

**Status:** ✅ Both fields are initialized and managed

---

### B. Validation (✅ CORRECT)

**File:** `ChangeEmailModal.tsx:40-56`
```typescript
const validate = (): boolean => {
  const errors: FieldErrors = {};
  const normalizedEmail = newEmail.trim();

  if (!normalizedEmail) {
    errors.newEmail = 'Email is required';
  } else if (!EMAIL_REGEX.test(normalizedEmail)) {
    errors.newEmail = 'Please enter a valid email address';
  }

  if (!currentPassword) {                            // ← currentPassword REQUIRED
    errors.currentPassword = 'Current password is required';
  }

  setFieldErrors(errors);
  return Object.keys(errors).length === 0;
};
```

**Status:** ✅ Both fields are validated and required

---

### C. Payload Construction (✅ CORRECT)

**File:** `ChangeEmailModal.tsx:64-65`
```typescript
createMutation.mutate(
  { newEmail: newEmail.trim(), currentPassword },  // ← BOTH FIELDS SEND
  {
    onSuccess: () => { ... },
    onError: (err) => { ... },
  }
);
```

**Status:** ✅ Payload contains both required fields

---

### D. API Call (✅ CORRECT)

**File:** `accountApi.ts:18-21`
```typescript
createEmailChange: async (data: EmailChangeRequest): Promise<EmailChangeResponse> => {
  const response = await axiosClient.post<EmailChangeResponse>(
    '/api/v1/account/email/change-request',
    data
  );
  return response.data;
},
```

**Status:** ✅ API correctly forwards data to backend

---

### E. Authorization Header (✅ CORRECT)

**File:** `axios-client.ts:13-24`
```typescript
axiosClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = authStorageService.getAccessToken();
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;  // ← AUTO-ADDED
    }
    return config;
  },
  ...
);
```

**Status:** ✅ Authorization header is automatically added

---

### F. Error Handling (✅ MOSTLY CORRECT)

**File:** `ChangeEmailModal.tsx:72-96`

```typescript
onError: (err) => {
  const axiosError = err as AxiosError<{ message: string }>;
  const status = axiosError.response?.status;
  const message = axiosError.response?.data?.message;

  if (status === 400) {
    // Check for specific messages
    if (message?.toLowerCase().includes('current password is required')) {
      setFieldErrors((prev) => ({ ...prev, currentPassword: 'Current password is required' }));
    } else if (message?.toLowerCase().includes('invalid password')) {
      setFieldErrors((prev) => ({ ...prev, currentPassword: 'Invalid password' }));
    } else if (message?.toLowerCase().includes('email already in use')) {
      setFieldErrors((prev) => ({ ...prev, newEmail: 'Email already in use' }));
    } else if (message?.toLowerCase().includes('rate limit')) {
      setServerError('Too many requests. Please try again later.');
    } else {
      // 🔴 All other 400 errors fall here (including EMAIL_CHANGE_BLOCKED_BOOTSTRAP_ACCOUNT)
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

**Status:** ✅ Error handling is comprehensive. 🔴 **Note:** `EMAIL_CHANGE_BLOCKED_BOOTSTRAP_ACCOUNT` is shown as-is (generic handler)

---

## 4. TESTING VERIFICATION

**File:** `ChangeEmailModal.test.tsx`

### Test Case: Payload Correctness (Line 117-129)
```typescript
it('calls mutate with email and password on valid submit', async () => {
  renderModal();
  const user = userEvent.setup();
  await user.type(screen.getByLabelText(/new email/i), 'new@test.com');
  await user.type(screen.getByLabelText(/current password/i), 'myPassword1');
  await user.click(screen.getByRole('button', { name: /save/i }));
  await waitFor(() => {
    expect(mockMutate).toHaveBeenCalledWith(
      { newEmail: 'new@test.com', currentPassword: 'myPassword1' },  // ← VERIFIED
      expect.any(Object)
    );
  });
});
```

✅ Test confirms: **Both `newEmail` and `currentPassword` are sent in mutation**

---

## 5. RECOMMENDATIONS

### Current Status Verification

**Frontend is working as designed:**
- ✅ Both `currentPassword` and `newEmail` are collected
- ✅ Both fields are validated as required
- ✅ Both fields are sent in the API request
- ✅ Authorization header is properly attached
- ✅ Error messages from backend are displayed to users
- ✅ Tests verify payload structure

### The Current Error: `EMAIL_CHANGE_BLOCKED_BOOTSTRAP_ACCOUNT`

**Backend Analysis Needed:**
1. What is a "bootstrap account"?
2. Why is email change blocked for this account type?
3. Should this be communicated via different error message?
4. Is this a temporary block or permanent?

### Optional Frontend Improvements (Not Required)

If the backend wants more control over error messages:

**Option A: Structured Error Codes** (Recommended)
```typescript
// Backend returns:
{
  "status": 400,
  "code": "EMAIL_CHANGE_BLOCKED_BOOTSTRAP_ACCOUNT",
  "message": "Email change is not available for bootstrap accounts. Please contact support."
}

// Frontend creates mapping:
const ERROR_MESSAGES: Record<string, string> = {
  'EMAIL_CHANGE_BLOCKED_BOOTSTRAP_ACCOUNT':
    'Email change is not available for your account type.',
  'INVALID_PASSWORD': 'Password is incorrect',
  'EMAIL_IN_USE': 'This email is already registered',
};

// Use:
const userMessage = ERROR_MESSAGES[code] || message;
```

**Option B: Message Translation** (if needed)
```typescript
// Support i18n for backend error messages
const i18nErrorMap = {
  'en': { ... },
  'ru': { ... },
};
```

**Option C: Error Logging** (for analytics)
```typescript
if (status === 400) {
  console.error('EMAIL_CHANGE_ERROR', {
    code: error.response?.data?.code,
    message: error.response?.data?.message,
    timestamp: new Date().toISOString(),
    userId: userId
  });
}
```

---

## 6. CONCLUSION

**The frontend email change mechanism is fully functional and correctly implemented.**

### ✅ What Works
- Data collection from form
- Client-side validation
- API payload formatting
- Authorization header management
- Error handling and display
- User feedback (success/error states)

### ⚠️ What Needs Backend Investigation
- Why `EMAIL_CHANGE_BLOCKED_BOOTSTRAP_ACCOUNT` error is returned?
- Is this expected behavior?
- Is user account status preventing the change?
- What action should the user take?

### 📌 Next Steps
1. Investigate backend logs for this specific error
2. Determine if error is intentional or a bug
3. If intentional, consider enhancing error message for clarity
4. If bug, fix backend validation logic
5. Frontend does not need code changes

---

**Report Generated:** 2026-06-05
**Status:** ✅ NO FRONTEND FIXES NEEDED

