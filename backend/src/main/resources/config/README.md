# SchoolPoint Configuration Modules

## Overview

Configuration is modularized by domain. Each file is imported via `spring.config.import`.

```
application.yml
  └── config/
      ├── database.yml      — Datasource, Hikari pool, JPA, Flyway
      ├── security.yml       — JWT, schoolpoint security
      ├── mail.yml           — SMTP connection settings
      ├── admin.yml          — Bootstrap admin credentials
      ├── frontend.yml       — Frontend URL, CORS, Swagger, i18n, mail provider
      ├── logging.yml        — Log levels, patterns
      ├── actuator.yml       — Health probes, metrics, prometheus, info
      ├── outbox.yml         — Outbox retry/recovery
      ├── detector.yml       — PDF detector proxy URL/key/timeouts/limits
      └── resilience.yml     — Circuit breaker + retry
```

## File Details

### `database.yml`
- **Prefix**: `spring.datasource`, `spring.jpa`, `spring.flyway`, `spring.data.web`
- **ENV**: `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`, `DB_POOL_MAX`, `DB_POOL_IDLE_TIMEOUT`, `DB_POOL_MAX_LIFETIME`, `DB_POOL_CONNECT_TIMEOUT`, `HIBERNATE_BATCH_SIZE`, `HIBERNATE_BATCH_FETCH_SIZE`

### `security.yml`
- **Prefix**: `security.jwt`, `schoolpoint.security`
- **ENV**: `JWT_SECRET` (Base64-encoded, min 32 bytes after decode), `JWT_ISSUER`, `JWT_AUDIENCE`, `JWT_EXPIRATION`, `SECURITY_BATCH_INVALIDATION_THRESHOLD`

### `mail.yml`
- **Prefix**: `spring.mail`
- **ENV**: `MAIL_HOST`, `MAIL_PORT`, `MAIL_USERNAME`, `MAIL_PASSWORD`, `MAIL_TIMEOUT`

### `admin.yml`
- **Prefix**: `app.admin`
- **ENV**: `BOOTSTRAP_ADMIN_USERNAME`, `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_INITIAL_PASSWORD`, `STRICT_PASSWORD_POLICY`

### `frontend.yml`
- **Prefix**: `app.frontend-url`, `app.cors`, `app.swagger`, `app.i18n`, `app.mail`
- **ENV**: `FRONTEND_URL`, `CORS_ALLOWED_ORIGINS`, `SWAGGER_ENABLED`, `I18N_DEFAULT_LANGUAGE`, `MAIL_PROVIDER`, `MAIL_FROM_EMAIL`, `MAIL_FROM_NAME`, `RESEND_API_KEY`

### `logging.yml`
- **Prefix**: `logging`
- **ENV**: `LOG_LEVEL`, `LOG_LEVEL_SQL`, `LOG_LEVEL_SECURITY`, `LOG_PATTERN`

### `actuator.yml`
- **Prefix**: `management`
- **ENV**: `MANAGEMENT_ENDPOINTS`, `MANAGEMENT_HEALTH_DETAILS`, `MANAGEMENT_PROMETHEUS_ENABLED`, `MANAGEMENT_PORT`

### `outbox.yml`
- **Prefix**: `outbox`
- **ENV**: `OUTBOX_MAX_RETRIES`, `OUTBOX_BASE_DELAY_SECONDS`, `OUTBOX_ENABLE_JITTER`, `OUTBOX_JITTER_FACTOR`, `OUTBOX_STALE_THRESHOLD`, `OUTBOX_RECOVERY_BATCH_SIZE`

### `resilience.yml`
- **Prefix**: `resilience4j.circuitbreaker`, `resilience4j.retry`
- **ENV**: `CB_RESEND_*`, `CB_SMTP_*`, `RETRY_RESEND_*`, `RETRY_SMTP_*`

### `detector.yml`
- **Prefix**: `app.detector`
- **ENV**: `DETECTOR_BASE_URL` (server-side detector origin), `DETECTOR_API_KEY` (server-side `X-API-Key`, never sent to browser), `DETECTOR_CONNECT_TIMEOUT_MS` (default 3000), `DETECTOR_READ_TIMEOUT_MS` (default 40000), `DETECTOR_MAX_FILE_BYTES` (default 52428800 / 50 MB), `DETECTOR_RATE_LIMIT_PER_MINUTE` (default 30 per IP)
