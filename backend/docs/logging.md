# SchoolPoint — Logging Architecture

## Overview

SchoolPoint uses SLF4J + Logback as the logging framework with Logstash Logback Encoder for structured JSON output. The system provides:

- Colorized console output for development
- Structured file logging with daily rotation
- JSON logging ready for ELK / Grafana Loki
- MDC-enriched context (requestId, userId, correlationId, IP, method, URI)
- Marker-based category filtering
- Stable EventIds for grep-able logs
- Automatic sensitive data masking
- AOP-based performance, slow query, and scheduler logging

## Libraries

| Library | Version | Purpose |
|---------|---------|---------|
| SLF4J | 3.x (via Spring Boot) | Logging facade |
| Logback | 1.5.x (via Spring Boot) | Logging implementation |
| Logstash Logback Encoder | 8.0 | Structured JSON output |
| Jansi | (managed by Spring Boot) | Colorized console output |

## Configuration Files

| File | Purpose |
|------|---------|
| `src/main/resources/logback-spring.xml` | Main logback configuration (appenders, patterns, levels) |
| `src/main/resources/config/logging.yml` | Spring Boot logging level overrides |
| `application-{profile}.yml` | Profile-specific log level overrides |

---

## Log Levels

| Level | When to Use |
|-------|-------------|
| `ERROR` | Unexpected failures that require attention (system errors, unhandled exceptions) |
| `WARN` | Recoverable problems (validation failures, business rule violations, retryable errors, slow operations) |
| `INFO` | Significant business events (user login, entity created/updated/deleted, lifecycle changes) |
| `DEBUG` | Diagnostic information for troubleshooting (method entry/exit, query parameters, internal state) |
| `TRACE` | Extremely detailed diagnostic (SQL bind parameters, frame-level details) |

## Package-Level Configuration

```
ru.ildar.schoolpoint          → INFO (DEBUG in dev/local)
org.springframework           → INFO
org.springframework.security  → WARN
org.hibernate.SQL             → WARN (DEBUG in dev/local)
org.hibernate.orm.jdbc.bind   → OFF (TRACE in dev/local)
org.flywaydb                  → INFO
com.zaxxer.hikari             → INFO
```

---

## MDC Fields

Every HTTP log line includes these MDC fields:

| Field | Source | Description |
|-------|--------|-------------|
| `correlationId` | CorrelationIdFilter | X-Correlation-Id header or generated UUID |
| `requestId` | RequestContextEnricher | Unique UUID per request |
| `method` | RequestContextEnricher | HTTP method (GET, POST, etc.) |
| `uri` | RequestContextEnricher | Request URI |
| `ip` | RequestContextEnricher | Client IP (X-Forwarded-For or remote addr) |
| `userId` | RequestContextEnricher | Authenticated user ID (if available) |
| `username` | RequestContextEnricher | Authenticated username (if available) |
| `event` | LogEvent enum | Stable event code (e.g. AUTH-002) |
| `exceptionCategory` | ExceptionClassifier | VALIDATION, BUSINESS, SECURITY, DATABASE, INFRASTRUCTURE, UNEXPECTED |
| `durationMs` | AOP aspects | Operation duration in milliseconds |
| `operation` | PerformanceLoggingAspect | Class.method name |
| `scheduler` | SchedulerLoggingAspect | Scheduler class.method name |

---

## Filter Chain Order

```
HIGHEST_PRECEDENCE      CorrelationIdFilter     — sets correlationId in MDC
HIGHEST_PRECEDENCE + 1  RequestContextEnricher  — sets requestId, method, uri, ip, userId
1                       RateLimitingFilter
10                      VisibilityFilter
20                      ScreenPermissionFilter
...                     JwtAuthenticationFilter
LOWEST_PRECEDENCE - 1   RequestLoggingFilter    — logs request completion
LOWEST_PRECEDENCE       TranslationRequestCacheFilter
```

---

## How to Write Logs

### Fluent API (preferred for all new code)

```java
// INFO — business events with EventId
log.atInfo()
    .addKeyValue("event", LogEvent.USER_CREATED)
    .addKeyValue("userId", user.getId())
    .log("User created");

// WARN — recoverable problems
log.atWarn()
    .addKeyValue("identifier", SensitiveDataMasker.maskEmail(email))
    .setCause(ex)
    .log("Login failed: {}", reason);

// ERROR — unexpected failures
log.atError()
    .addKeyValue("event", LogEvent.SYSTEM_ERROR)
    .addKeyValue("studentId", studentId)
    .setCause(exception)
    .log("Cannot calculate semester grade");

// With Marker
log.atInfo()
    .addMarker(LogMarkers.SECURITY)
    .addKeyValue("event", LogEvent.AUTH_LOGIN_SUCCESS)
    .addKeyValue("userId", user.getId())
    .log("Login successful");
```

### StructuredLogger (for domain events)

```java
@RequiredArgsConstructor
public class UserService {
    private final StructuredLogger structuredLog;

    public void createUser(CreateUserCommand cmd) {
        // Automatically adds MARKER, eventId, and formats consistently
        structuredLog.businessEvent(LogEvent.USER_CREATED, "userId", user.getId());
    }
}
```

### Traditional API (legacy — acceptable in existing code)

```java
log.info("User created: userId={}, email={}", id, email);
log.error("Cannot calculate grade", exception);
```

**Rule**: All new code MUST use the fluent API or StructuredLogger. Existing code may be migrated incrementally.

---

## LogMarkers

Markers enable category-based log filtering in logback-spring.xml and ELK/Loki.

```java
import static ru.ildar.schoolpoint.config.logging.LogMarkers.*;

log.atInfo().addMarker(SECURITY).log("...");
log.atWarn().addMarker(DATABASE).addMarker(SLOW).log("...");
```

Available markers:

| Marker | Purpose |
|--------|---------|
| `SECURITY` | Authentication, authorization, token operations |
| `DATABASE` | SQL queries, connection pool, JPA operations |
| `API` | HTTP request/response logging |
| `CACHE` | Cache hit/miss, eviction |
| `AUDIT` | Business audit trail |
| `MAIL` | Email sending, template rendering |
| `SLOW` | Performance warnings (combine with other markers) |
| `SCHEDULER` | Scheduler start/complete/fail |
| `BUSINESS` | Business domain events |

---

## LogEvent (Event IDs)

Stable, grep-able event identifiers for searchable logs.

```java
log.atInfo()
    .addKeyValue("event", LogEvent.AUTH_LOGIN_SUCCESS)
    .addKeyValue("userId", user.getId())
    .log("Login successful");
// Output: ... [AUTH-002] Login successful userId=42
```

| Code | Event | Description |
|------|-------|-------------|
| AUTH-001 | AUTH_LOGIN_REQUEST | Login request received |
| AUTH-002 | AUTH_LOGIN_SUCCESS | Login successful |
| AUTH-003 | AUTH_LOGIN_FAILED | Login failed |
| AUTH-004 | AUTH_PASSWORD_RESET_REQUESTED | Password reset requested |
| USER-001 | USER_CREATED | User created |
| USER-002 | USER_LOCKED | User locked |
| USER-003 | USER_UNLOCKED | User unlocked |
| USER-004 | USER_DELETED | User deleted |
| GRADE-001 | GRADE_CREATED | Grade created |
| PERF-001 | SLOW_QUERY | Slow database query |
| PERF-002 | SLOW_SERVICE | Slow service method |
| SCHED-001 | SCHEDULER_START | Scheduler job started |
| SCHED-002 | SCHEDULER_COMPLETE | Scheduler job completed |
| SCHED-003 | SCHEDULER_FAILED | Scheduler job failed |

---

## Sensitive Data Masking

### Automatic Masking (logback-spring.xml)

The `MaskingMessageConverter` automatically masks sensitive patterns in all log messages:

- `Bearer eyJhbGci...` → `Bearer ********`
- `eyJ...sub...secret...sig` → `eyJ***...***sig`
- `password=secret123` → `password=********`
- `token=abc123` → `token=********`

### Manual Masking (in code)

```java
import ru.ildar.schoolpoint.config.logging.SensitiveDataMasker;

log.atInfo()
    .addKeyValue("email", SensitiveDataMasker.maskEmail(user.getEmail()))    // j***@example.com
    .addKeyValue("phone", SensitiveDataMasker.maskPhone(phone))             // ****4567
    .addKeyValue("ip", SensitiveDataMasker.maskIp(ip))                      // 192.168.***.***
    .log("User registered");
```

---

## AOP Annotations

### @LogPerformance

Automatic performance logging for service methods.

```java
@LogPerformance(thresholdMs = 300)
public LoginResponse login(LoginCommand command) {
    // If this takes > 300ms, a WARN log is emitted automatically
}
```

- Emits `LogEvent.SLOW_SERVICE` with `operation` and `durationMs`
- Adds `LogMarkers.SLOW` marker
- Also logs ERROR if method throws an exception

### @LogSlowQuery

Automatic slow query logging for repository methods.

```java
@LogSlowQuery(thresholdMs = 500)
public List<UserEntity> findActiveUsers() {
    // If this takes > 500ms, a WARN log is emitted automatically
}
```

- Emits `LogEvent.SLOW_QUERY` with `repository`, `method`, `durationMs`
- Adds both `LogMarkers.DATABASE` and `LogMarkers.SLOW` markers

### @LogScheduler

Automatic scheduler job logging.

```java
@LogScheduler
@Scheduled(cron = "0 0 3 * * ?")
public void cleanupExpiredTokens() {
    // Automatically logs START, COMPLETE (with duration), or FAILED
}
```

- Emits `LogEvent.SCHEDULER_START`, `SCHEDULER_COMPLETE`, or `SCHEDULER_FAILED`
- Adds `LogMarkers.SCHEDULER` marker

---

## ExceptionClassifier

Classifies exceptions into categories for appropriate log levels:

| Category | Examples | Log Level |
|----------|----------|-----------|
| VALIDATION | BindException, MethodArgumentNotValid | WARN |
| BUSINESS | NotFoundException, ConflictException | WARN |
| SECURITY | AccessDeniedException, AuthenticationException | WARN |
| DATABASE | DataAccessException, OptimisticLock | ERROR |
| INFRASTRUCTURE | IOException, TimeoutException | ERROR |
| UNEXPECTED | Everything else | ERROR |

Usage:

```java
ExceptionCategory category = ExceptionClassifier.classify(ex);
log.atLevel(category.getLogLevel())
    .addKeyValue("exceptionCategory", category)
    .setCause(ex)
    .log("...");
```

---

## File Logging

Logs are written to `logs/` directory:

| File | Content | Rotation |
|------|---------|----------|
| `logs/schoolpoint.log` | Text format (masked) | Daily, 50MB max, 30 days, 1GB cap |
| `logs/schoolpoint-json.log` | JSON (Logstash, masked) | Daily, 50MB max, 30 days, 1GB cap |

Old files are compressed (`.gz`).

## JSON Appender (ELK / Loki)

The `JSON_FILE` appender outputs Logstash-compatible JSON:

```json
{
  "timestamp": "2025-01-15T12:14:52.532+03:00",
  "level": "INFO",
  "logger": "ru.ildar.schoolpoint.identity.application.service.IdentityService",
  "thread": "http-nio-8080-exec-1",
  "message": "[AUTH-002] Login successful",
  "markers": ["SECURITY"],
  "correlationId": "abc-123",
  "requestId": "def-456",
  "userId": "42",
  "username": "admin",
  "method": "POST",
  "uri": "/api/v1/identity/login",
  "ip": "192.168.1.100",
  "event": "AUTH-002",
  "application": "schoolpoint"
}
```

---

## What NOT to Log

| Sensitive Data | Reason | How to Handle |
|----------------|--------|---------------|
| Passwords / password hashes | Security risk | Auto-masked by MaskingMessageConverter |
| JWT tokens | Security risk | Auto-masked by MaskingMessageConverter |
| Bearer tokens | Security risk | Auto-masked by MaskingMessageConverter |
| Email addresses | GDPR / privacy | Use `SensitiveDataMasker.maskEmail()` |
| Phone numbers | GDPR / privacy | Use `SensitiveDataMasker.maskPhone()` |
| Database connection strings | Security risk | Never log |
| API keys / secrets | Security risk | Never log |

**Rule**: Never log raw credentials, tokens, or PII. The `MaskingMessageConverter` handles most cases automatically. For emails and phones in structured data, use `SensitiveDataMasker` explicitly.

---

## Audit vs Technical Logging

| Aspect | AuditService (Business) | Logback (Technical) |
|--------|------------------------|---------------------|
| Purpose | Business compliance trail | Developer diagnostics |
| Storage | Database (audit_events table) | Files / ELK |
| Content | Who did what to which entity | How the system behaved |
| Format | Structured AuditEvent entities | Log lines with MDC |
| Retention | Configurable (AuditRetentionService) | 30 days / 1GB |

**Rule**: Never duplicate. If an event is business-critical, use AuditService. If it's technical/debug, use Logback.
