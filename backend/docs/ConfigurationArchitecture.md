# Configuration Architecture

## Rationale

SchoolPoint uses a modular configuration architecture based on Spring Boot 3.4+ `spring.config.import`. Each domain concern has its own YAML file, allowing teams to work on different configuration areas independently.

## Design Principles

1. **Single Responsibility** — each config file addresses exactly one domain
2. **Fail Fast** — mandatory parameters without fallback; missing ENV → startup failure
3. **Immutable ConfigurationProperties** — all custom properties are immutable records with `@Validated`
4. **Environment-driven** — all secrets and environment-specific values from ENV, never from files
5. **Profile isolation** — local development values never appear in common config

## File Map

```
application.yml
  └── config/
      ├── database.yml      # Datasource, Hikari, JPA, Flyway
      ├── security.yml       # JWT, schoolpoint security
      ├── mail.yml           # SMTP connection
      ├── admin.yml          # Bootstrap admin
      ├── frontend.yml       # Frontend URL, CORS, Swagger, i18n, mail provider
      ├── logging.yml        # Log levels, patterns
      ├── actuator.yml       # Health, Metrics, Prometheus, Info
      ├── outbox.yml         # Outbox retry/recovery
      └── resilience.yml     # Circuit breaker + retry per service
```

## Profile Hierarchy

```
application-local.yml   # Local development: localhost DB, dev JWT, swagger on
         ↓
application-dev.yml     # Dev/staging: ENV-based, debug logging
         ↓
application-stage.yml   # Pre-prod: ENV-based, strict policy
         ↓
application-prod.yml    # Production: ENV-only, swagger off, prometheus on
```

## ConfigurationProperties Catalog

All custom properties use Spring Boot's constructor binding with records.

| File | Prefix | Class | Mandatory |
|------|--------|-------|-----------|
| `security.yml` | `security.jwt` | `JwtProperties` | secret, issuer, audience |
| `frontend.yml` | `app.cors` | `CorsProperties` | allowed-origins |
| `admin.yml` | `app.admin` | `AdminProperties` | username, email (password when bootstrap creates) |
| `frontend.yml` | `app.mail` | `MailProperties` | from-email, from-name |
| `frontend.yml` | `app.i18n` | `I18nProperties` | default-language |
| `frontend.yml` | `app.swagger` | `SwaggerProperties` | — |
| `database.yml` | `schoolpoint.security` | `SecurityProperties` | — |
| `database.yml` | `outbox` | `OutboxProperties` | recovery.stale-threshold |
| `database.yml` | `outbox.retry` | `RetryProperties` | max-retries, base-delay-seconds |
| `database.yml` | `outbox.cleanup` | `OutboxCleanupProperties` | — |
| `security.yml` | `schoolpoint.onboarding` | `OnboardingProperties` | — |
| `actuator.yml` | `audit` | `AuditProperties` | — |

## Environment Variable Categories

### Mandatory (fail-fast)

`DB_URL`, `DB_USERNAME`, `DB_PASSWORD`, `JWT_SECRET` (Base64-encoded, min 32 bytes after decode), `JWT_ISSUER`, `JWT_AUDIENCE`,
`FRONTEND_URL`, `CORS_ALLOWED_ORIGINS`, `BOOTSTRAP_ADMIN_USERNAME`, `BOOTSTRAP_ADMIN_EMAIL`,
`BOOTSTRAP_ADMIN_INITIAL_PASSWORD`, `MAIL_FROM_EMAIL`, `MAIL_FROM_NAME`

### Feature-specific

`MAIL_HOST`, `MAIL_PORT`, `MAIL_USERNAME`, `MAIL_PASSWORD` — required when `MAIL_PROVIDER=smtp`
`RESEND_API_KEY` — required when `MAIL_PROVIDER=resend`

### Optional

`DB_POOL_MAX`, `DB_POOL_IDLE_TIMEOUT`, `DB_POOL_MAX_LIFETIME`, `JWT_EXPIRATION`,
`SWAGGER_ENABLED`, `STRICT_PASSWORD_POLICY`, `LOG_LEVEL`, `MANAGEMENT_ENDPOINTS`,
`MANAGEMENT_PORT`, `MANAGEMENT_HEALTH_DETAILS`, `MANAGEMENT_PROMETHEUS_ENABLED`

## Security

- **JWT**: validates `issuer`, `audience`, `expiration`, and `clock skew`. Secret must be Base64-encoded and decode to ≥ 32 bytes for HS256. Generate with: `openssl rand -base64 32`.
- **Swagger**: explicitly disabled in production profile. Additional protection at infrastructure level.
- **Bootstrap**: password validated at admin creation, never at configuration binding. Enables bootstrap to be disabled without requiring a password.
- **CORS**: `List<String>` via `CorsProperties`, configured per environment.
- **Actuator**: health details hidden in production, prometheus exposed for monitoring.

## Migration Guide

When adding a new config file:

1. Create `config/<module>.yml`
2. Add to `spring.config.import` in `application.yml`
3. Create `@ConfigurationProperties` record with `@Validated`
4. Add ENV variables to environment configs
5. Update `config/README.md` and `docs/ConfigurationArchitecture.md`
6. Add test in `ApplicationConfigImportTest`
