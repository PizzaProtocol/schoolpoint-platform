package ru.ildar.schoolpoint.audit.dsl;

import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.audit.service.AuditAttemptContext;

/**
 * Точка входа для Audit DSL.
 *
 * <p>Бизнес-сервисы инжектят этот {@link Service} через конструктор
 * и используют декларативный API без знаний об инфраструктуре публикации:
 *
 * <pre>{@code
 * audit.record()
 *     .created(subject)           // subject implements AuditableEntity
 *     .by(currentUser)
 *     .commit();
 * }</pre>
 *
 * <p>Все зависимости поставляются через Spring DI.
 * Никаких статических методов, Service Locator или глобального состояния.
 */
@Service
public class Audit {

    private final AuditEventComposer composer;
    private final AuditAttemptContext attemptContext;

    public Audit(AuditEventComposer composer, AuditAttemptContext attemptContext) {
        this.composer = composer;
        this.attemptContext = attemptContext;
    }

    public AuditDsl record() {
        return new AuditDsl(composer, attemptContext);
    }
}
