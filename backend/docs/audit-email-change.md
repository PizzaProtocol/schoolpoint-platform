# Email Change Feature — Comprehensive Audit Report

## 1. Architecture Overview

### Endpoints
| Method | Path | Purpose |
|--------|------|---------|
| `POST` | `/api/v1/account/email/change-request` | Initiate email change (sends confirmation to **current** email) |
| `GET` | `/api/v1/account/email/confirm?token=...` | Confirm email change with token from email |

### Call Chain

```
POST change-request
  → AccountEmailController.requestEmailChange()
    → EmailChangeService.createRequest()
      → @Transactional
        → validatePassword()
        → normalizeEmail(newEmail)
        → check duplicate (existsByEmailIgnoreCase)
        → check rate limit (1/min, 5/hour)
        → generate 32-byte SecureRandom token
        → hash token with SHA-256
        → persist EmailChangeRequestEntity (status=PENDING, ttl=10min)
        → publish EmailChangeRequestedEvent via ApplicationEventPublisher
      → AFTER_COMMIT:
        → EmailChangeRequestedEventListener
          → render HTML via EmailTemplateService.emailChangeRequest()
          → EmailService.send() → EmailProvider.send() → ResendEmailProvider.send()
            → WebClient POST https://api.resend.com/emails

GET confirm?token=XXX
  → AccountEmailController.confirmEmailChange()
    → EmailChangeService.confirmEmailChange()
      → @Transactional
        → SHA-256(token) → lookup EmailChangeRequestEntity
        → validate status=PENDING, not expired
        → check duplicate email again
        → user.updateEmail(normalizedNewEmail)
        → userRepository.save() (triggers tokenVersion++)
        → request.confirm()
        → emailChangeRequestRepository.save()
        → publish EmailChangeConfirmedEvent
      → AFTER_COMMIT:
        → EmailChangeConfirmedEventListener
          → send email to OLD address (notification)
          → send email to NEW address (confirmation)
```

---

## 2. Security Analysis

### ✅ Token Generation — Strong
- **32 bytes** (256 bits) from `java.security.SecureRandom`
- Hex-encoded → 64-char token
- Not guessable, not predictable

### ✅ Token Storage — Correct
- **Only SHA-256 hash** stored in DB (`token_hash` column)
- Raw token never persisted
- `UNIQUE` constraint on `token_hash`

### ✅ Token Transmission — Correct
- Raw token included in confirmation link sent via email
- Never logged (token explicitly redacted via `toString()` in entity)
- Link is HTTPS (production)

### ✅ tokenVersion++ on Email Change — Correct
- `userRepository.save()` triggers JPA `@PreUpdate` or setter → `tokenVersion++`
- JWT `AuthenticationProvider.validateTokenVersion()` compares JWT claim vs DB
- **All existing JWTs (access + refresh) invalidated immediately**
- User must re-authenticate

### ✅ JWT Claims Include tokenVersion
- `JwtService.generateAccessToken()` embeds `user.getTokenVersion()` as `TOKEN_VERSION` claim
- Token is signed with HS256

### ✅ Password Required for Initiation
- User must provide current password to request email change
- Prevents account takeover via leaked session alone

### ✅ Email Normalization
- `UserIdentityNormalizer.normalizeEmail()` trims, lowercases with `Locale.ROOT`, validates format
- Prevents case-confusion attacks

### ⚠️ Token Expiration
- TTL = 10 minutes (configurable via `app.email-change.token-ttl`)
- Expired tokens are rejected as `TOKEN_EXPIRED`

---

## 3. Data Integrity & Race Condition Analysis

### ✅ PESSIMISTIC_WRITE Lock on Confirmation
- `emailChangeRequestRepository.findByTokenHashForUpdate()` uses `@Lock(PESSIMISTIC_WRITE)`
- Two simultaneous confirmation requests for the same token: second blocks, then sees status=CONFIRMED

### ✅ Duplicate Email Detection
- `userRepository.existsByEmailIgnoreCase()` checks before update
- DB has **two** protections:
  1. `UNIQUE` constraint on `users.email` (V37/V55 migration)
  2. `CREATE UNIQUE INDEX uk_users_email_lower ON users(LOWER(email))` (V38 migration)
- `DataIntegrityViolationException` caught if race condition slips through

### ⚠️ TOCTOU Window (Low Risk)
```
1. existsByEmailIgnoreCase("new@example.com") → false
2. Another request inserts "new@example.com" for a DIFFERENT user
3. user.updateEmail("new@example.com") → DataIntegrityViolationException
```
- Handled by catch → `EmailChangeException("Email already in use")`
- No data corruption

### ✅ Unique Partial Index
```sql
CREATE UNIQUE INDEX uq_email_change_pending_email
  ON email_change_requests (LOWER(new_email)) WHERE status = 'PENDING';
```
- Prevents two PENDING requests with the same normalized email
- Good design

---

## 4. Reliability & Resilience Analysis

### ❌ No Outbox Pattern for Email Events (Medium Severity)
- `EmailChangeRequestedEvent` and `EmailChangeConfirmedEvent` use synchronous `ApplicationEventPublisher`
- If app crashes **after** transaction commits but **before** email is sent → email is **lost**
- Outbox infrastructure exists in project (`OutboxPublisher`, `OutboxProcessorService`) but **not used** for this flow
- Risk is moderate: emails can be silently dropped on crash/failover

### ✅ `@TransactionalEventListener(phase = AFTER_COMMIT)`
- Event listener runs **only after** the originating transaction commits
- If transaction rolls back → no event → no email sent (correct)
- If listener throws → transaction is already committed → email lost (by design, no rollback possible)

### ⚠️ No Timeout on ResendEmailProvider WebClient (Medium Severity)
- `WebClient.create()` with **no explicit timeout**
- If Resend API hangs → thread blocks indefinitely
- In production with many requests → thread pool exhaustion

### ⚠️ No Email Sending Retry
- If `ResendEmailProvider.send()` throws (network failure, 5xx), `EmailDeliveryException` propagates
- No Spring Retry / backoff mechanism
- Email is silently lost

---

## 5. Rate Limiting Analysis

### ✅ Rate Limit Implementation
- `EmailChangeService` rate limit cache: `ConcurrentHashMap<String, Deque<Instant>>`
- 1 request per 60 seconds per user
- 5 requests per 3600 seconds per user
- Separate by user ID

### ⚠️ Rate Limit Resets on Restart (Low Severity)
- In-memory rate limit → cleared on app restart
- TODO comment in code acknowledges this
- Acceptable for current scale

---

## 6. Logging & Audit

### ✅ Email Change Request Event is Logged
- `log.info("Email change requested: user={}, newEmail={}")` (hashed)
- Not leaking PII to logs

### ❌ No Audit Log for Confirmation
- `confirmEmailChange()` does **not** log the event
- Hard to trace "who changed email to what" after the fact
- Consider adding an audit log entry

---

## 7. Code Quality Observations

### ✅ Clean Separation of Concerns
- `AccountEmailController` → thin controller
- `EmailChangeService` → business logic
- `EmailChangeRequestEntity` → JPA entity
- `EmailChangeRequestedEvent` / `EmailChangeConfirmedEvent` → domain events
- `EmailTemplateService` → email rendering
- `EmailService` / `EmailProvider` / `ResendEmailProvider` → email delivery

### ✅ Error Handling
- All exceptions extend `EmailChangeException` (runtime, `@ResponseStatus`)
- Consistent error responses with `EmailChangeErrorCode` enum

### ✅ CSRF / XSS
- GET endpoint with query param token → no CSRF needed
- Token can only be used once (status check)
- No sensitive data in response

### ⚠️ EmailConfiguration.java is Empty
- `src/main/java/.../email/EmailConfiguration.java` exists but is **empty**
- Dead code or placeholder

---

## 8. Summary of Issues

| # | Severity | Issue | File |
|---|----------|-------|------|
| 1 | **Medium** | No outbox pattern — email lost on crash after commit | `EmailChangeRequestedEventListener`, `EmailChangeConfirmedEventListener` |
| 2 | **Medium** | No timeout on Resend `WebClient` | `ResendEmailProvider` |
| 3 | **Low** | No retry for email sending failures | `EmailChangeRequestedEventListener` |
| 4 | **Low** | Rate limit reset on restart (in-memory) | `EmailChangeService` |
| 5 | **Low** | No audit log on email change confirmation | `EmailChangeService.confirmEmailChange()` |
| 6 | **Info** | Empty `EmailConfiguration.java` | `EmailConfiguration.java` |

### Recommendations

1. **Add WebClient timeout** to `ResendEmailProvider`:
   - `httpClient.responseTimeout(Duration.ofSeconds(10))`
   - `httpClient.connectTimeout(Duration.ofSeconds(5))`

2. **Add retry** with exponential backoff on email failures (or delegate to a background queue)

3. **Consider outbox pattern** if email reliability is critical

4. **Add audit logging** on email change confirmation

5. **Clean up** empty `EmailConfiguration.java`
