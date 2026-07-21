package ru.ildar.schoolpoint.common.infrastructure.outbox;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.BeansException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.config.BeanPostProcessor;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import ru.ildar.schoolpoint.common.domain.event.DomainEvent;
import ru.ildar.schoolpoint.common.mail.EmailService;

import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

/**
 * Regression test for the {@link OutboxScheduler} transaction-boundary
 * fix: verifies the canonical Outbox safety claim that a poison event
 * in the middle of a batch does not roll back the events that came
 * before it (independent commits) and does not roll forward to skip
 * the events that come after it (the for-loop continues).
 *
 * <p><strong>Scenario under test:</strong>
 * <pre>
 *   10 events
 *   event 1 - 5  -> processed successfully
 *   event 6      -> listener throws RuntimeException (caught by processor)
 *   events 7 - 10 -> processed successfully (loop continues)
 *
 *   Expected state:
 *   1 - 5 = PROCESSED    (independent commits, not rolled back by 6's failure)
 *   6     = FAILED       (markAsFailed in same TX as the catch block)
 *   7 - 10 = PROCESSED   (loop continues, no abort)
 * </pre>
 *
 * <p>Note: a "true JVM crash" scenario (where the listener throws an
 * {@link Error} that escapes the catch block) cannot be reproduced in
 * a JUnit test because Spring's
 * {@link org.springframework.context.event.EventListenerFactory} routes
 * listener exceptions through a {@code TaskExecutor} / error-handler
 * that swallows {@code Error} subclasses. The lease-expiry recovery
 * path is exercised by
 * {@code OutboxTransactionBoundaryRegressionIT.crashedWorker_leaseExpired_eventIsRecovered}.
 *
 * <p><strong>How the synthetic event type is registered:</strong> a
 * {@link BeanPostProcessor} in the {@link TestConfig} intercepts the
 * {@link EventTypeRegistry} bean right after its construction and
 * registers {@link CrashOnNthEventPayload} before
 * {@link EventTypeRegistry#freeze()} fires on
 * {@link org.springframework.boot.context.event.ApplicationReadyEvent}.
 */
@SpringBootTest
@ActiveProfiles("postgres")
@TestPropertySource(properties = {
        // Make the @Scheduled ticker effectively dormant so it does
        // not race with the test's direct processOutboxBatch() calls
        // and re-acquire FAILED events during the test's await window.
        "outbox.load-control.base-poll-interval-ms=600000",
        // Push the retry horizon far into the future so a FAILED
        // event in the test does NOT become immediately eligible for
        // re-acquisition by the next scheduled tick.
        "outbox.retry.base-delay-seconds=3600",
        "outbox.retry.enable-jitter=false"
})
class OutboxMidBatchCrashIT {

    public static final String CRASH_EVENT_TYPE_KEY = "CrashOnNthEventPayload.v1";

    @Component
    static class CrashOnNthEventListener {
        static final AtomicInteger CALL_COUNT = new AtomicInteger();
        static volatile Mode MODE = Mode.NONE;
        static volatile int CRASH_ON_NTH = -1;

        @EventListener
        public void handle(CrashOnNthEventPayload payload) {
            int n = CALL_COUNT.incrementAndGet();
            if (CRASH_ON_NTH > 0 && n == CRASH_ON_NTH && MODE == Mode.THROW_RUNTIME) {
                throw new RuntimeException("Simulated poison event at #" + n);
            }
        }
    }

    enum Mode {
        NONE,
        THROW_RUNTIME
    }

    @TestConfiguration
    static class TestConfig {
        @Bean
        @Primary
        EmailService noOpEmailService() {
            return new EmailService(null) {
                @Override
                public void send(String to, String subject, String body) {
                    // no-op for tests
                }
            };
        }

        // Spring's component scan does NOT pick up @Component on a
        // static inner class of a test class, so we register the
        // listener explicitly as a @Bean.
        @Bean
        CrashOnNthEventListener crashListener() {
            return new CrashOnNthEventListener();
        }

        /**
         * Registers {@link CrashOnNthEventPayload} with the
         * {@link EventTypeRegistry} as soon as the registry bean is
         * constructed, before the registry's own
         * {@code @EventListener(ApplicationReadyEvent)} freezes it.
         * A {@code BeanPostProcessor} is the only reliable hook
         * because {@code BeanFactoryPostProcessor}s run BEFORE the
         * registry is created.
         */
        @Bean
        BeanPostProcessor eventTypeRegistrar() {
            return new BeanPostProcessor() {
                @Override
                public Object postProcessAfterInitialization(Object bean, String beanName) throws BeansException {
                    if (bean instanceof EventTypeRegistry registry) {
                        try {
                            registry.register(CRASH_EVENT_TYPE_KEY, CrashOnNthEventPayload.class);
                        } catch (IllegalArgumentException | IllegalStateException alreadyRegistered) {
                            // Idempotent re-registration
                        }
                    }
                    return bean;
                }
            };
        }
    }

    @Autowired
    private OutboxEventRepository outboxEventRepository;

    @Autowired
    private OutboxScheduler outboxScheduler;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private EventTypeRegistry eventTypeRegistry;

    @BeforeEach
    void setUp() {
        jdbcTemplate.update("DELETE FROM outbox_events");
        CrashOnNthEventListener.CALL_COUNT.set(0);
        CrashOnNthEventListener.MODE = Mode.NONE;
        CrashOnNthEventListener.CRASH_ON_NTH = -1;

        try {
            eventTypeRegistry.register(CRASH_EVENT_TYPE_KEY, CrashOnNthEventPayload.class);
        } catch (IllegalArgumentException | IllegalStateException ignored) {
            // already registered or frozen
        }
    }

    @AfterEach
    void tearDown() {
        jdbcTemplate.update("DELETE FROM outbox_events");
        CrashOnNthEventListener.MODE = Mode.NONE;
        CrashOnNthEventListener.CRASH_ON_NTH = -1;
    }

    /**
     * Verifies the canonical Outbox safety claim enabled by the
     * transaction-boundary fix:
     * <ul>
     *   <li>Events 1-5 are {@code PROCESSED} (independent commits,
     *       not rolled back by event 6's failure)</li>
     *   <li>Event 6 is {@code FAILED} with the simulated error message</li>
     *   <li>Events 7-10 are {@code PROCESSED} (the for-loop continued)</li>
     * </ul>
     * <p>Without the fix (outer @Transactional + REQUIRES_NEW), events
     * 1-5 would be stuck in PROCESSING because the processor's
     * REQUIRES_NEW TX couldn't see the uncommitted acquisition UPDATE.
     */
    @Test
    void poisonEventCaught_doesNotCorruptAlreadyProcessedOrSubsequentEvents() {
        int total = 10;
        int crashOn = 6;
        List<UUID> rowIds = persistCrashEvents(total);

        CrashOnNthEventListener.MODE = Mode.THROW_RUNTIME;
        CrashOnNthEventListener.CRASH_ON_NTH = crashOn;

        outboxScheduler.processOutboxBatch();

        // Wait for the batch to complete: the poison event's catch
        // block runs markAsFailed in the same TX, and the loop
        // continues to events 7-10.
        await().atMost(Duration.ofSeconds(10))
                .pollInterval(Duration.ofMillis(200))
                .untilAsserted(() -> {
                    OutboxEventEntity e6 = outboxEventRepository
                            .findById(rowIds.get(crashOn - 1)).orElseThrow();
                    assertThat(e6.getStatus()).isEqualTo(OutboxStatus.FAILED);
                });

        Map<UUID, OutboxEventEntity> state = new HashMap<>();
        for (UUID id : rowIds) {
            state.put(id, outboxEventRepository.findById(id).orElseThrow());
        }

        // Events 1-5: PROCESSED
        for (int i = 0; i < crashOn - 1; i++) {
            OutboxEventEntity e = state.get(rowIds.get(i));
            assertThat(e.getStatus())
                    .as("Event #%d (before poison) must be PROCESSED", i + 1)
                    .isEqualTo(OutboxStatus.PROCESSED);
            assertThat(e.getProcessedAt())
                    .as("Event #%d processedAt must be set", i + 1)
                    .isNotNull();
            assertThat(e.getProcessingToken())
                    .as("Event #%d token must be cleared on PROCESSED", i + 1)
                    .isNull();
        }

        // Event 6: FAILED with the simulated message
        OutboxEventEntity crashed = state.get(rowIds.get(crashOn - 1));
        assertThat(crashed.getErrorMessage())
                .as("Failed event must have a non-blank error message")
                .isNotBlank();
        assertThat(crashed.getErrorMessage())
                .as("Error message must mention the simulated crash")
                .contains("Simulated poison event");
        assertThat(crashed.getRetryCount())
                .as("Failed event must have retry_count=1")
                .isEqualTo(1);
        assertThat(crashed.getNextRetryAt())
                .as("Failed event must have a next_retry_at scheduled")
                .isNotNull();

        // Events 7-10: PROCESSED (the loop continued past the poison)
        for (int i = crashOn; i < total; i++) {
            OutboxEventEntity e = state.get(rowIds.get(i));
            assertThat(e.getStatus())
                    .as("Event #%d (after poison) must be PROCESSED", i + 1)
                    .isEqualTo(OutboxStatus.PROCESSED);
            assertThat(e.getProcessedAt())
                    .as("Event #%d processedAt must be set", i + 1)
                    .isNotNull();
        }
    }

    private List<UUID> persistCrashEvents(int count) {
        List<UUID> rowIds = new java.util.ArrayList<>(count);
        for (int i = 0; i < count; i++) {
            UUID rowId = UUID.randomUUID();
            String json = """
                    {"eventId":"%s","occurredAt":"%s","counter":%d,"marker":"event-%d"}
                    """.formatted(UUID.randomUUID(), Instant.now(), i + 1, i + 1);
            try (var connection = jdbcTemplate.getDataSource().getConnection();
                 var ps = connection.prepareStatement("""
                         INSERT INTO outbox_events (
                             id, aggregate_type, aggregate_id, event_type, payload,
                             status, retry_count, created_at, version
                         ) VALUES (?, ?, ?, ?, ?::jsonb, ?, ?, ?, ?)
                         """)) {
                ps.setObject(1, rowId);
                ps.setString(2, "Test");
                ps.setString(3, "agg-" + i);
                ps.setString(4, CRASH_EVENT_TYPE_KEY);
                ps.setString(5, json);
                ps.setString(6, "PENDING");
                ps.setInt(7, 0);
                ps.setTimestamp(8, java.sql.Timestamp.from(Instant.now()));
                ps.setLong(9, 0L);
                ps.executeUpdate();
            } catch (Exception e) {
                throw new RuntimeException("Failed to insert synthetic event", e);
            }
            rowIds.add(rowId);
        }
        return rowIds;
    }

    /**
     * Synthetic event payload used only by the mid-batch crash tests.
     * The {@link CrashOnNthEventListener} subscribes to this class and
     * throws a {@link RuntimeException} on the Nth invocation.
     */
    public record CrashOnNthEventPayload(
            UUID eventId,
            Instant occurredAt,
            int counter,
            String marker
    ) implements DomainEvent {
    }
}
