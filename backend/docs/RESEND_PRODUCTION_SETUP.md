# Resend production setup (alternative provider)

This document describes how to wire the SchoolPoint mail subsystem to a
custom, production-grade Resend account.

> **Note:** As of the Outlook SMTP migration, the default active
> provider is `smtp` (Microsoft Outlook 365). Resend is still fully
> supported and selectable via configuration; see `§6` for the
> switch. See `SMTP_YANDEX_SETUP.md` for the default-provider
> configuration.

## 1. Why a custom domain

By default, Resend is used in **sandbox mode** with the sender address
`school-point@resend.dev`. In sandbox mode, Resend restricts the
recipient list to the account owner's verified email — every other
recipient produces `HTTP 403 validation_error` and our outbox dead-letters
the event. See `ResendEmailProvider.classifyHttpStatus(403) → PERMANENT`
for the classification.

To send to any recipient, the project must use a custom domain.

## 2. Purchase and verify a domain

1. Buy a domain (e.g. `schoolpoint.app`).
2. In the Resend dashboard, **Domains → Add Domain**, enter the
   hostname (e.g. `schoolpoint.app`).
3. Resend shows the DNS records you must add at your registrar. The
   required record types are:

   | Type  | Host                      | Value (example)                              |
   |-------|---------------------------|----------------------------------------------|
   | TXT   | `resend._domainkey`       | Resend-provided DKIM public key              |
   | TXT   | `@` (apex)                | `v=spf1 include:amazonses.com -all`          |
   | MX    | `send`                    | `feedback-smtp.us-east-1.amazonses.com` (priority 10) |
   | TXT   | `send` or `@`             | Resend-provided DMARC record (`v=DMARC1; …`)  |

4. Wait for DNS propagation (up to 48 hours, usually minutes). Resend
   flips the status to **Verified** when the records are seen.

## 3. Pick a sender address

Use a sub-address dedicated to transactional email, e.g.
`no-reply@schoolpoint.app` (or any sub-address on the verified domain).
Avoid `noreply@`, `mail@`, `admin@` etc. that are typically used for
two-way correspondence.

## 4. Configure SchoolPoint

Set the following environment variables (or the corresponding
`app.mail.*` properties):

```bash
MAIL_PROVIDER=resend
MAIL_FROM_EMAIL=no-reply@schoolpoint.app
MAIL_FROM_NAME=SchoolPoint
RESEND_API_KEY=re_...your_production_key...
```

The `EmailConfigurationValidator` will refuse to start the application
if any of these is missing for the Resend provider. See
`EmailConfigurationValidator.validateResend(...)`.

The production key MUST be created in the Resend dashboard with the
**Sending access** scope (not the **Full access** scope).

## 5. Verify SPF and DKIM

After deployment, send a test email to an external mailbox and inspect
the message headers:

- `Authentication-Results` should contain `spf=pass` and `dkim=pass`
  from `amazonses.com` (Resend's underlying platform).
- The `From:` header should display the display name correctly:
  `SchoolPoint <no-reply@schoolpoint.app>`.

You can use https://www.mail-tester.com/ for a comprehensive
spam-score check.

## 6. DNS record examples (schoolpoint.app)

```
; DKIM (Resend will provide the actual value)
resend._domainkey.schoolpoint.app. 3600 IN TXT "v=DKIM1; p=MIIBIjANBgkqhki..."

; SPF
schoolpoint.app. 3600 IN TXT "v=spf1 include:amazonses.com -all"

; MX (feedback, optional but recommended)
send.schoolpoint.app. 3600 IN MX 10 feedback-smtp.us-east-1.amazonses.com.

; DMARC
_dmarc.schoolpoint.app. 3600 IN TXT "v=DMARC1; p=reject; rua=mailto:dmarc@schoolpoint.app"
```

## 7. Health check

After deployment, verify the active provider is reachable:

```bash
curl https://app.schoolpoint.app/actuator/mail
```

The response includes `available`, `successCount`, `failureCount`,
`lastSuccessEpochMs`, `lastFailureEpochMs`, and the active
`provider`. The endpoint never returns API keys or email bodies.

## 8. Switching providers

To switch to SMTP (the default), update configuration only:

```yaml
app:
  mail:
    provider: smtp
```

Or remove the `app.mail.provider` line entirely — `smtp` is the
default. The Resend bean is then removed from the context and the
SMTP provider takes over. See `SMTP_YANDEX_SETUP.md` for the
Outlook configuration.
