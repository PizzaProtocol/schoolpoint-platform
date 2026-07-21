package ru.ildar.schoolpoint.audit.dsl;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.StringAuditDetails;
import ru.ildar.schoolpoint.audit.service.DelegatingAuditAttemptContext;
import ru.ildar.schoolpoint.audit.service.SystemAuditAttemptContext;
import ru.ildar.schoolpoint.auth.model.CurrentUser;

import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/**
 * Проверяет, что {@link AuditDsl} работает без HTTP-запроса.
 *
 * <p>В не-HTTP контексте (scheduler, startup, outbox recovery)
 * {@link DelegatingAuditAttemptContext} автоматически выбирает
 * {@link SystemAuditAttemptContext} — no-op реализацию.
 * DSL не должен бросать исключения и должен успешно завершать commit().
 */
@ExtendWith(MockitoExtension.class)
@DisplayName("AuditDsl outside HTTP request")
class AuditDslSystemContextTest {

    @Mock
    private AuditEventComposer composer;

    private DelegatingAuditAttemptContext delegatingContext;

    private AuditDsl dsl;

    @BeforeEach
    void setUp() {
        var systemContext = new SystemAuditAttemptContext();
        // HttpAuditAttemptContext не может быть создан вне HTTP-запроса,
        // поэтому передаём null — DelegatingAuditAttemptContext должен
        // безопасно выбрать systemContext.
        delegatingContext = new DelegatingAuditAttemptContext(null, systemContext);
        dsl = new AuditDsl(composer, delegatingContext);
    }

    @Test
    @DisplayName("commit() without HTTP request does not throw")
    void commitOutsideHttpRequest() {
        dsl.custom(AuditEventType.USER_CREATED, "USER", "42", "john",
                new StringAuditDetails("test"))
            .by(new CurrentUser(1L, "system", false, "System", List.of("SYSTEM_ADMIN")))
            .commit();

        verify(composer).composeAndDispatch(any());
    }

    @Test
    @DisplayName("commit() with high-level API without HTTP request")
    void commitHighLevelApiOutsideHttpRequest() {
        var entity = new TestAuditableEntity(1L, "test-entity");

        dsl.created(entity)
            .by(1L, "system", "System", List.of("SYSTEM_ADMIN"))
            .commit();

        verify(composer).composeAndDispatch(any());
    }

    @Test
    @DisplayName("multiple commit() calls outside HTTP request")
    void multipleCommitsOutsideHttpRequest() {
        for (int i = 0; i < 5; i++) {
            dsl.custom(AuditEventType.USER_CREATED, "USER", String.valueOf(i), "user" + i,
                    new StringAuditDetails("batch"))
                .by(new CurrentUser(1L, "system", false, "System", List.of("SYSTEM_ADMIN")))
                .commit();
        }

        verify(composer, times(5)).composeAndDispatch(any());
    }

    /**
     * Минимальная реализация AuditableEntity для теста.
     */
    private record TestAuditableEntity(Long id, String name)
            implements ru.ildar.schoolpoint.audit.annotation.AuditableEntity {

        @Override
        public AuditEventType auditCreateEvent() {
            return AuditEventType.USER_CREATED;
        }

        @Override
        public AuditEventType auditUpdateEvent() {
            return AuditEventType.USER_UPDATED;
        }

        @Override
        public AuditEventType auditDeleteEvent() {
            return AuditEventType.USER_DELETED;
        }

        @Override
        public AuditEventType auditArchivedEvent() {
            return AuditEventType.USER_DELETED;
        }

        @Override
        public AuditEventType auditRestoredEvent() {
            return AuditEventType.USER_RESTORED;
        }

        @Override
        public String auditResourceType() {
            return "TEST_ENTITY";
        }

        @Override
        public String auditResourceId() {
            return id != null ? id.toString() : null;
        }

        @Override
        public String auditResourceName() {
            return name;
        }
    }
}
