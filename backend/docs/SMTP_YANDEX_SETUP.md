# SchoolPoint — Yandex SMTP Setup (default email provider)

The default `smtp` email provider is configured to talk to
**`smtp.yandex.ru:465` over implicit SSL** using the mailbox
**`urazbakhtiniv@yandex.ru`**.

This page replaces the older `SMTP_OUTLOOK_SETUP.md` (which is kept for
historical reference but is **no longer the recommended default**).

> For the alternative provider (Resend HTTP API), see
> [`RESEND_PRODUCTION_SETUP.md`](./RESEND_PRODUCTION_SETUP.md).

## 1. What is shipped

| Component | Default value | Source of truth |
|-----------|---------------|-----------------|
| Host | `smtp.yandex.ru` | `spring.mail.host` (env `MAIL_HOST`) |
| Port | `465` (implicit SSL) | `spring.mail.port` (env `MAIL_PORT`) |
| Username | `urazbakhtiniv@yandex.ru` | `spring.mail.username` (env `MAIL_USERNAME`) |
| Password | **never in YAML** | env `MAIL_PASSWORD` (legacy: `SMTP_PASSWORD`) |
| From address | `urazbakhtiniv@yandex.ru` | `app.mail.from-email` (env `MAIL_FROM_EMAIL`) |
| Display name | `SchoolPoint` | `app.mail.from-name` |
| `mail.smtp.ssl.enable` | `true` | `spring.mail.properties.mail.smtp.ssl.enable` |
| `mail.smtp.starttls.enable` | `false` | `spring.mail.properties.mail.smtp.starttls.enable` |
| `mail.smtp.auth` | `true` | `spring.mail.properties.mail.smtp.auth` |
| Timeouts | 10 000 ms each | `mail.smtp.{connection,timeout,writetimeout}` |

> The Yandex SMTP relay rejects authentication attempts with a regular
> account password when **2FA is enabled** on the mailbox. You MUST
> generate an **App Password** — see step 2.

## 2. Generate a Yandex App Password

1. Sign in to <https://passport.yandex.ru> as `urazbakhtiniv@yandex.ru`.
2. Enable two-factor authentication (Account → Security → Two-factor
   authentication) if it is not already on.
3. Open <https://passport.yandex.ru/security/app-passwords>.
4. Click **"Create new password"**.
   - Name: `SchoolPoint` (or anything descriptive).
   - Scope: **"Mail"**.
5. Copy the generated 16-character lowercase password (for example
   `gefngxkqdnmbfomu`). It is shown **once** — paste it into your
   secrets store immediately.
6. Place it in your environment:

   ```bash
   export MAIL_USERNAME=urazbakhtiniv@yandex.ru
   export MAIL_PASSWORD=gefngxkqdnmbfomu
   ```

   Optional (defaults already cover these):

   ```bash
   export MAIL_HOST=smtp.yandex.ru
   export MAIL_PORT=465
   export MAIL_FROM_EMAIL=urazbakhtiniv@yandex.ru
   ```

   Legacy fallback (still accepted, emits a deprecation warning):

   ```bash
   export SMTP_USERNAME=urazbakhtiniv@yandex.ru
   export SMTP_PASSWORD=gefngxkqdnmbfomu
   ```

## 3. Required environment variables

| Variable | Required | Default in `application.yml` | Notes |
|----------|:--------:|------------------------------|-------|
| `MAIL_USERNAME` | yes | `urazbakhtiniv@yandex.ru` | Auth user (must match the From address) |
| `MAIL_PASSWORD` | yes | *(empty)* | App password from step 2 |
| `MAIL_HOST` | no  | `smtp.yandex.ru` | |
| `MAIL_PORT` | no  | `465` | |
| `MAIL_FROM_EMAIL` | no | `urazbakhtiniv@yandex.ru` | Must equal `MAIL_USERNAME` (Yandex requirement) |
| `LOGGING_MAIL_LEVEL` | no | `INFO` | Set to `DEBUG` to dump SMTP wire protocol |
| `APP_MAIL_DEBUG` | no  | `false` | Toggles `mail.smtp.debug=true` on the underlying JavaMail session |

## 4. Why port 465 (and not 587)

Yandex exposes both:

- **465** — implicit SSL/TLS from the very first byte
- **587** — STARTTLS (plaintext handshake, then `STARTTLS` upgrade)

The Spring Boot configuration targets **465** because it is simpler
(no upgrade race condition, no `EHLO`/`STARTTLS` ordering) and
matches the default `JavaMailSenderImpl` behavior when
`mail.smtp.ssl.enable=true` is set.

If you must use **587** (some corporate firewalls strip port 465),
override the YAML or set env vars to:

```bash
MAIL_PORT=587
```

and add the following properties to `application.yml`:

```yaml
spring.mail.properties:
  mail.smtp.ssl.enable: false
  mail.smtp.starttls.enable: true
  mail.smtp.starttls.required: true
```

## 5. Verifying the configuration on startup

When the application boots, the following log lines are emitted
once (search for `[MAIL]`):

```
[MAIL] Provider: SMTP
[MAIL] From email configured: true (urazbakhtiniv@yandex.ru)
[MAIL] Password source: MAIL_PASSWORD
[MAIL] Password length: 16
[MAIL] SMTP host: smtp.yandex.ru:465
[MAIL] SMTP auth: true
[MAIL] SMTP starttls: false
[MAIL] SMTP ssl.enable: true
[MAIL] SMTP Debug: DISABLED
```

If you see:

- `Password source: spring.mail.password` — your env var did not
  reach the process. Check `.env` / Docker `-e` / process supervisor.
- `Password source: SMTP_PASSWORD` — you are on the legacy env var.
  Rename it to `MAIL_PASSWORD` (the validator prints
  `MAIL_CONFIGURATION_DEPRECATED: env var 'SMTP_PASSWORD' is deprecated`).
- `WARN MAIL_CONFIGURATION_DEPRECATED` — same as above.
- A `WARN MAIL_PASSWORD_LEGACY` line — you set both, the canonical
  one wins.
- `ERROR EMAIL_CONFIGURATION_VALIDATION_FAILED` — at least one of
  the four required keys (host/port/username/password) is missing.
  The application refuses to start.

For full SMTP protocol dumps (AUTH LOGIN, MAIL FROM, RCPT TO, DATA,
250 OK lines), set `LOGGING_MAIL_LEVEL=DEBUG` and
`APP_MAIL_DEBUG=true`. The `SMTP_DEBUG:` lines from
`MailDebugLogger` and the `DEBUG protocol:` lines from
`org.eclipse.angus.mail` will both appear.

## 6. End-to-end smoke test

Once the application is running with the real Yandex credentials:

```bash
# 1. Registration confirmation email
curl -X POST http://localhost:8080/api/v1/auth/register \
  -H 'Content-Type: application/json' \
  -d '{
    "username": "smoke-test",
    "email":    "your-real-recipient@gmail.com",
    "password": "P@ssword123!"
  }'

# 2. Dev-only arbitrary send (dev profile only)
curl -X POST http://localhost:8080/api/dev/test-email \
  -H 'Content-Type: application/json' \
  -d '{"to":"your-real-recipient@gmail.com","subject":"Yandex smoke","body":"hello"}'

# 3. Password reset
curl -X POST http://localhost:8080/api/v1/auth/password/reset/request \
  -H 'Content-Type: application/json' \
  -d '{"email":"your-real-recipient@gmail.com"}'

# 4. Email change
curl -X POST http://localhost:8080/api/v1/account/email/change-request \
  -H 'Content-Type: application/json' \
  -H 'Authorization: Bearer <access-token>' \
  -d '{"newEmail":"your-real-recipient+new@gmail.com"}'
```

For each scenario, the log must contain **all five** of:

```
EMAIL_SEND_STARTED  provider=smtp to=u***@gmail.com subject="..."
[EMAIL_DEBUG] BEFORE javaMailSender.send()
[EMAIL_DEBUG] AFTER javaMailSender.send() SUCCESS
[EMAIL_DEBUG] SMTP completed in NN ms
[EMAIL_DEBUG] SMTP server accepted message
```

(or `EMAIL_SEND_FAILED` with full stacktrace at the bottom if the
relay rejected it — see [§7](#7-common-errors).)

## 7. Common errors

| Yandex response | Meaning | Fix |
|-----------------|---------|-----|
| `535 5.7.8 Error: authentication failed` | Wrong username / wrong / expired App Password | Regenerate App Password, check `MAIL_PASSWORD` |
| `553 5.7.1 Sender address rejected: not owned by user` | `MAIL_FROM_EMAIL` ≠ `MAIL_USERNAME` | Set both to `urazbakhtiniv@yandex.ru` |
| `421 4.7.7 Try again later` | Yandex is throttling your IP / too many recipients per minute | Lower `app.mail.outbox.batch-size`, retry after backoff |
| `554 5.7.1 Message rejected as spam` | DKIM/SPF misconfigured or content flagged | Check `From:` header matches authenticated user, review message body |
| `Connection refused` / `Connection timed out` | Firewall blocks port 465 | Switch to 587 (see [§4](#4-why-port-465-and-not-587)) or open port 465 outbound |
| SSL handshake errors | Corporate proxy intercepts TLS | Install proxy CA in JVM truststore, or switch to 587 + STARTTLS |
| `EHLO not recognized` | Server expects different protocol | You are talking to port 465 with `ssl.enable=false` (or vice-versa) |

## 8. Health check

`/actuator/health` includes a top-level `mail` indicator:

```json
{
  "status": "UP",
  "components": {
    "mail": {
      "status": "UP",
      "details": {
        "provider":   "smtp",
        "smtpHost":   "smtp.yandex.ru",
        "smtpPort":   "465",
        "smtpUsername": "u***v@yandex.ru",
        "sslEnable":  "true",
        "starttls":   "false"
      }
    }
  }
}
```

`status: UP` means the bean is wired and configured. It does **not**
open a live SMTP connection — for a real liveness probe use the dev
endpoint above or a scheduled `OutboxProcessorService` execution.

## 9. Production checklist

- [ ] `MAIL_USERNAME=urazbakhtiniv@yandex.ru`
- [ ] `MAIL_PASSWORD=<16-char App Password from step 2>`
- [ ] `MAIL_FROM_EMAIL` (optional, defaults to `urazbakhtiniv@yandex.ru`)
- [ ] Outbound **TCP 465** is open from the host (Yandex will *not*
      fall back to 587)
- [ ] Reverse-DNS / SPF for your sending IP is set (if you ever switch
      the From address)
- [ ] `/actuator/health` exposes `mail` indicator (and your
      monitoring scrapes it)
- [ ] `MAIL_CONFIGURATION_DEPRECATED` warning is **absent** in
      startup logs (means you are on the canonical `MAIL_PASSWORD`)
- [ ] One real send per scenario in [§6](#6-end-to-end-smoke-test)
      produced a `SMTP server accepted message` line
