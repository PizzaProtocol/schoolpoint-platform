# Outlook SMTP production setup (DEPRECATED — superseded by Yandex)

> **Status: DEPRECATED.** The SchoolPoint default email provider is now
> **Yandex SMTP** (`smtp.yandex.ru:465` over implicit SSL,
> mailbox `urazbakhtiniv@yandex.ru`). See
> [`SMTP_YANDEX_SETUP.md`](./SMTP_YANDEX_SETUP.md) for the current
> setup guide.
>
> This file is kept for historical reference only. The
> `application.yml` defaults, the validator rules, and the
> `MailProperties` defaults no longer point at Outlook.

This document describes how to wire the SchoolPoint mail subsystem to a
Microsoft Outlook 365 mailbox via SMTP. It is **no longer the default**
and the code no longer assumes Outlook-specific shapes.

## 1. Why Yandex replaced Outlook

Yandex SMTP (`smtp.yandex.ru:465` over implicit SSL) replaced the
previous Outlook 365 configuration (`smtp.office365.com:587` over
STARTTLS, mailbox `school-point@outlook.com`) on the active default
branch. If you still need Outlook for a specific deployment, see the
override recipe at the bottom of `SMTP_YANDEX_SETUP.md`.

The Resend provider is still available as an alternative (see
`RESEND_PRODUCTION_SETUP.md`); switching is a config change only.

## 2. Microsoft account requirements

Microsoft 365 disables basic authentication for most tenants. The
account that signs in via SMTP must satisfy **one** of the following:

- **App Password** — the account has multi-factor authentication (MFA)
  enabled and an App Password has been generated at
  <https://account.microsoft.com/security> → **Advanced options** →
  **App passwords**. The App Password is what you put into
  `MAIL_PASSWORD`.
- **SMTP AUTH enabled at the tenant** — the tenant administrator has
  enabled `SmtpClientAuthenticationDisabled = $false` for the
  mailbox (per-user, in Exchange admin center, or via
  `Set-CASMailbox -Identity school-point@outlook.com
  -SmtpClientAuthenticationDisabled $false`).
- **Direct send** — not used by SchoolPoint; requires routing
  `*.mail.protection.outlook.com` MX records.

If neither of the first two is true, SMTP `AUTH` fails with
`535 5.7.139 Authentication unsuccessful` and the SchoolPoint outbox
records a `MailAuthenticationException` → `PERMANENT` failure. The
provider retry policy will **not** re-attempt; the event is moved to
`DEAD_LETTER` for operator inspection.

## 3. Required environment variables

| Variable           | Required | Default                | Description                       |
|--------------------|----------|------------------------|-----------------------------------|
| `MAIL_PASSWORD`    | **yes**  | (none)                 | App Password (or mailbox password if basic auth enabled). **Canonical** env var. |
| `SMTP_PASSWORD`    | fallback | (none)                 | Legacy alias for `MAIL_PASSWORD`; logs a deprecation warning on use. |
| `MAIL_PROVIDER`    | no       | `smtp`                 | Provider name; set to `resend` to switch |
| `MAIL_FROM_EMAIL`  | no       | `school-point@outlook.com` | From address                    |
| `MAIL_FROM_NAME`   | no       | `SchoolPoint`          | Display name                      |

The remaining technical SMTP configuration lives in
`application.yml` under the standard `spring.mail.*` keys
(`host=smtp.office365.com`, `port=587`, `username=school-point@outlook.com`,
`starttls.enable=true`, `auth=true`, `connectiontimeout=10s`,
`timeout=10s`, `writetimeout=10s`). Override any of these via
`SPRING_MAIL_*` environment variables if needed.

The `password` line uses a chained placeholder:

```yaml
spring.mail.password: ${MAIL_PASSWORD:${SMTP_PASSWORD:}}
```

This is the binding that Spring Boot applies when constructing the
`JavaMailSenderImpl` bean and is the **only** path by which the
password reaches the SMTP `AUTH` command. The chain resolves as:
`MAIL_PASSWORD` first, then legacy `SMTP_PASSWORD`, then empty
(startup validation will then fail-fast with a clear error). The
`EmailConfigurationValidator` reads the same fallback chain for
consistency.

## 4. Local development

Add to `.env` (or the IDE run configuration):

```bash
MAIL_PASSWORD=<your-outlook-app-password>
```

If you have an existing `.env` from the previous SMTP_PASSWORD-based
configuration, you can keep `SMTP_PASSWORD=<value>` — it is still
honoured as a fallback, but a one-time deprecation warning is logged
at startup:

```
MAIL_CONFIGURATION_DEPRECATED: env var 'SMTP_PASSWORD' is deprecated, rename to 'MAIL_PASSWORD'. Support for 'SMTP_PASSWORD' will be removed in a future release.
```

Start the application with the dev profile:

```bash
SPRING_PROFILES_ACTIVE=dev ./mvnw spring-boot:run
```

The startup log reports:

```
[MAIL] Active provider: SMTP
[MAIL] From email configured: true (school-point@outlook.com)
[MAIL] Secret source: environment variables (env var MAIL_PASSWORD)
[MAIL] SMTP host: smtp.office365.com:587
```

If `MAIL_PASSWORD` is missing, startup **fails** with:

```
[MAIL] Configuration validation failed for provider 'smtp':
- spring.mail.password (or MAIL_PASSWORD / SMTP_PASSWORD) is missing or blank — SMTP credentials MUST come from the MAIL_PASSWORD env var, never from application.yml
```

This is intentional: there is no secure default, and silently falling
back to a dummy credential would let broken builds ship.

## 5. Test endpoint (dev profile only)

`DevEmailController` is active only when the `dev` profile is enabled.
It exposes a minimal way to verify the SMTP path end-to-end:

```bash
curl -X POST http://localhost:8080/api/dev/test-email \
  -H 'Content-Type: application/json' \
  -d '{"email":"you@example.com"}'
```

Response on success (`200`):

```json
{"status":"sent","provider":"smtp","email":"you@example.com"}
```

Response on SMTP failure (`502`):

```json
{"status":"failed","provider":"smtp","email":"you@example.com"}
```

The endpoint validates the email shape (`@Email`) and returns `400` on
malformed input. The mailbox address is masked in the application log
(e.g. `y***u@example.com`).

The controller is `@Profile("dev")`-gated, so it is **never** available
in production builds. If you need a similar harness in staging, set
`SPRING_PROFILES_ACTIVE=dev,prod` explicitly — but prefer
`/actuator/mail` for routine verification (see §7).

## 6. Switching back to Resend

The provider switch is a one-line config change:

```yaml
app:
  mail:
    provider: resend
```

Or via environment variable:

```bash
MAIL_PROVIDER=resend
RESEND_API_KEY=re_...
```

Spring loads `ResendEmailProvider` only when `app.mail.provider=resend`
is set, and removes `SmtpEmailProvider` from the context (it has
`matchIfMissing=true` for the SMTP path, and the Resend provider has
`@ConditionalOnProperty(havingValue="resend")`). The outbox pipeline
does not need to know which provider is active; it always calls
`EmailProviderFactory.active()`.

See `RESEND_PRODUCTION_SETUP.md` for the full Resend configuration
(API key, sender domain, DNS records).

## 7. Health and observability

Two endpoints report provider health:

### `/actuator/mail` (operator diagnostic)

The custom controller returns a JSON document that does not leak
secrets. SMTP configuration is summarised as:

```json
{
  "provider": "smtp",
  "available": true,
  "successCount": 12,
  "failureCount": 0,
  "lastSuccessEpochMs": 1717654321000,
  "lastFailureEpochMs": null,
  "config": {
    "smtpHost": "smtp.office365.com",
    "smtpPort": 587,
    "smtpUsername": "school-point@outlook.com",
    "smtpPasswordSet": true,
    "smtpAuth": true,
    "smtpStartTls": true
  }
}
```

The username is shown in full (it is not a secret); the password is
reported as a boolean `smtpPasswordSet`.

### `/actuator/health` (load-balancer probe)

Spring Boot's composite health indicator now includes a `mail` group
(`MailHealthIndicator`). It reports `UP` when the active provider's
`health()` returns `true`, `DOWN` otherwise. Detailed
`reason` text is included in the `details.mail` block on `DOWN`.

## 8. Failure classification

SMTP failures are classified by `SmtpEmailProvider.classifyMailException`:

| Underlying cause                          | `MailFailureType` | Retry? |
|-------------------------------------------|-------------------|--------|
| `MailAuthenticationException`             | `PERMANENT`       | No     |
| `MailParseException`                      | `PERMANENT`       | No     |
| `SMTPSendFailedException` return code 5xx | `PERMANENT`       | No     |
| `SMTPSendFailedException` return code 4xx | `TRANSIENT`       | Yes    |
| `SocketTimeoutException`                  | `TRANSIENT`       | Yes    |
| `ConnectException` (refused / unreachable)| `TRANSIENT`       | Yes    |
| Other `IOException` (network reset, etc.) | `TRANSIENT`       | Yes    |
| Anything else                             | `TRANSIENT`       | Yes    |

Retries use Resilience4j with `maxAttempts=3`, exponential backoff
`1s → 2s → 4s` (capped at 10s). On exhaustion, `EMAIL_SEND_ABORTED`
is logged with `provider=smtp`, `to=<masked>`, `failureType=TRANSIENT`,
`reason=retries-exhausted`, `attempts=3`, and the last error detail.
The outbox event is then moved to `DEAD_LETTER` for manual recovery.

## 9. Smoke-test checklist

After deploying with `MAIL_PASSWORD` set, run the following to
confirm end-to-end behaviour:

1. `GET /actuator/health` → `status: UP`, `mail.status: UP`
2. `GET /actuator/mail` → `available: true`, `smtpPasswordSet: true`
3. (dev profile) `POST /api/dev/test-email` with your own address → 200
4. `POST /api/v1/auth/register` with a real address → registration
   email arrives within ~30 seconds
5. `POST /api/v1/auth/email/verify` flow → verification email arrives
6. `POST /api/v1/auth/email/change` → confirmation email arrives
7. `POST /api/v1/auth/password/reset` → reset email arrives
8. Trigger an operator-initiated system notification → arrives
