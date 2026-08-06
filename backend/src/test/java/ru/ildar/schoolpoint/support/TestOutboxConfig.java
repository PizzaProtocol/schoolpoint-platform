package ru.ildar.schoolpoint.support;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Primary;
import ru.ildar.schoolpoint.audit.service.AuditPublisher;
import ru.ildar.schoolpoint.common.infrastructure.outbox.OutboxCleanupJob;
import ru.ildar.schoolpoint.common.infrastructure.outbox.OutboxEventRepository;
import ru.ildar.schoolpoint.common.infrastructure.outbox.OutboxProcessorService;
import ru.ildar.schoolpoint.common.infrastructure.outbox.OutboxScheduler;
import ru.ildar.schoolpoint.common.infrastructure.outbox.OutboxStartupRecovery;

/**
 * Test configuration that disables outbox background processing components.
 *
 * <p>This configuration prevents the outbox infrastructure from running during
 * integration tests by providing no-op implementations and mocks for components
 * that would otherwise interact with the database using PostgreSQL-specific
 * features (FOR UPDATE SKIP LOCKED) that are incompatible with H2.
 */
@Configuration
public class TestOutboxConfig {

    /**
     * No-op OutboxStartupRecovery that does nothing.
     * Replaces the real component to prevent recovery sweeps during tests.
     */
    @Bean
    @Primary
    public OutboxStartupRecovery outboxStartupRecovery() {
        return new OutboxStartupRecovery(null, null, null, null) {
            @Override
            public void recoverStuckEventsOnStartup() {
                // No-op: skip recovery during tests
            }
        };
    }

    /**
     * No-op OutboxScheduler that does nothing.
     * Prevents scheduled outbox processing during tests.
     */
    @Bean
    @Primary
    public OutboxScheduler outboxScheduler() {
        return new OutboxScheduler(
                null,  // outboxEventRepository - not used in no-op
                null,  // outboxProcessorService - not used in no-op
                null,  // entityManager - not used in no-op
                null,  // telemetryPublisher - not used in no-op
                null   // loadControl - not used in no-op
        ) {
            @Override
            public void processOutboxBatch() {
                // No-op: skip processing during tests
            }

            @Override
            public void recoverStuckEvents() {
                // No-op: skip recovery during tests
            }
        };
    }

    /**
     * No-op OutboxProcessorService that does nothing.
     * Prevents event processing during tests.
     */
    @Bean
    @Primary
    public OutboxProcessorService outboxProcessorService() {
        return new OutboxProcessorService(
                null,  // outboxEventRepository - not used in no-op
                null,  // eventPublisher - not used in no-op
                null,  // objectMapper - not used in no-op
                null,  // eventTypeRegistry - not used in no-op
                null,  // telemetryPublisher - not used in no-op
                null,  // retryPolicy - not used in no-op
                null   // clock - not used in no-op
        ) {
            @Override
            public void executeSingleEvent(java.util.UUID eventId) {
                // No-op: skip event execution during tests
            }
        };
    }

    /**
     * No-op OutboxCleanupJob that does nothing.
     * Prevents scheduled cleanup during tests.
     */
    @Bean
    @Primary
    public OutboxCleanupJob outboxCleanupJob() {
        return new OutboxCleanupJob(
                null,  // outboxEventRepository - not used in no-op
                null,  // processedEventRepository - not used in no-op
                null   // properties - not used in no-op
        ) {
            @Override
            public void cleanupProcessedEvents() {
                // No-op: skip cleanup during tests
            }

            @Override
            public void cleanupDeadEvents() {
                // No-op: skip cleanup during tests
            }

            @Override
            public void cleanupProcessedEventEntries() {
                // No-op: skip cleanup during tests
            }
        };
    }

    /**
     * OutboxEventRepository is intentionally NOT mocked here.
     *
     * <p>Spring Data JPA's {@code @EnableJpaRepositories} scanning creates the real
     * repository bean definition. Defining a {@code @Bean @Primary} mock in this
     * config causes a {@code BeanDefinitionOverrideException} in Spring 6.x because
     * the JPA repository definition is registered first by the JPA infrastructure,
     * and Spring 6.x disallows bean definition overrides by default.
     *
     * <p>Since all beans that interact with {@code OutboxEventRepository}
     * ({@link OutboxStartupRecovery}, {@link OutboxScheduler},
     * {@link OutboxProcessorService}, {@link OutboxCleanupJob}) are replaced with
     * no-op implementations above, the real repository bean is never called during
     * integration tests. The bean only needs to exist so that DI resolution succeeds.
     */

    /**
     * No-op AuditPublisher that silently drops all audit events.
     * Replaces the real component to prevent audit INSERTs into audit_events table
     * which uses jsonb/TIMESTAMPTZ types unsupported by H2.
     */
    @Bean
    @Primary
    public AuditPublisher auditPublisher() {
        return org.mockito.Mockito.mock(AuditPublisher.class);
    }
}
