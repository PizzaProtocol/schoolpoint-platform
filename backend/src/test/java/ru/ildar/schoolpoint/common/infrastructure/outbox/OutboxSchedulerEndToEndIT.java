package ru.ildar.schoolpoint.common.infrastructure.outbox;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import ru.ildar.schoolpoint.auth.dto.EmailChangeRequestDto;
import ru.ildar.schoolpoint.auth.entity.EmailChangeRequestEntity;
import ru.ildar.schoolpoint.auth.entity.EmailChangeStatus;
import ru.ildar.schoolpoint.auth.event.outbox.EmailChangeRequestedPayload;
import ru.ildar.schoolpoint.auth.repository.EmailChangeRequestRepository;
import ru.ildar.schoolpoint.auth.service.EmailChangeService;
import ru.ildar.schoolpoint.common.domain.event.DomainEvent;
import ru.ildar.schoolpoint.common.mail.EmailService;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.entity.UserTestBuilder;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

/**
 * End-to-end test of the outbox pipeline against real PostgreSQL 17.
 *
 * <p>Exercises the full chain:
 * <pre>
 *   EmailChangeService
 *     -> OutboxService.append
 *     -> OutboxPersistenceService (JPA save -> jsonb)
 *     -> OutboxScheduler.processOutboxBatch
 *     -> OutboxEventRepositoryImpl.acquireEventsForProcessing
 *        (raw JdbcTemplate + RowMapper)
 *     -> OutboxProcessorService.executeSingleEvent
 *     -> markAsProcessed
 * </pre>
 *
 * <p>This test asserts that the event reaches {@code PROCESSED}. Before the
 * transaction-boundary fix in {@code OutboxScheduler.processOutboxBatch},
 * the event would remain stuck in {@code PROCESSING} because the processor's
 * {@code REQUIRES_NEW} transaction could not see the uncommitted acquisition
 * UPDATE performed in the scheduler's outer transaction, so
 * {@code markAsProcessed} would match 0 rows (the processor read the
 * pre-acquisition row state and used a {@code null} processing token).
 */
@SpringBootTest
@ActiveProfiles("postgres")
class OutboxSchedulerEndToEndIT {

    /**
     * Replaces the production {@link EmailService} with a no-op test stub so
     * the {@link ru.ildar.schoolpoint.auth.event.listener.EmailChangeRequestedEventListener}
     * (which would otherwise try to reach SMTP) completes successfully and the
     * processor marks the event as {@code PROCESSED} instead of
     * {@code FAILED}.
     */
    @TestConfiguration
    static class NoOpEmailConfig {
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
    }

    @Autowired
    private EmailChangeService emailChangeService;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private EmailChangeRequestRepository emailChangeRequestRepository;

    @Autowired
    private OutboxEventRepository outboxEventRepository;

    @Autowired
    private OutboxService outboxService;

    @Autowired
    private OutboxScheduler outboxScheduler;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @BeforeEach
    void cleanOutboxTable() {
        jdbcTemplate.update("DELETE FROM outbox_events");
        jdbcTemplate.update("DELETE FROM email_change_requests");
        jdbcTemplate.update("DELETE FROM users WHERE email LIKE '%@e2e-pg-test.local'");
    }

    @AfterEach
    void cleanAfter() {
        jdbcTemplate.update("DELETE FROM outbox_events");
        jdbcTemplate.update("DELETE FROM email_change_requests");
        jdbcTemplate.update("DELETE FROM users WHERE email LIKE '%@e2e-pg-test.local'");
    }

    /**
     * Runs the full email-change flow through the real outbox pipeline:
     * persist event -&gt; scheduler acquires it -&gt; processor deserializes
     * it -&gt; processor marks it as {@code PROCESSED}.
     *
     * <p>This is the definitive end-to-end test of the entire outbox
     * pipeline. Before the transaction-boundary fix in
     * {@code OutboxScheduler.processOutboxBatch}, the event would be
     * acquired into {@code PROCESSING} but never reach {@code PROCESSED}
     * because the processor's {@code REQUIRES_NEW} transaction could not
     * see the uncommitted acquisition UPDATE, so {@code markAsProcessed}
     * would match 0 rows. The event would remain stuck in {@code PROCESSING}
     * forever, until the recovery sweep (lease expiration) eventually
     * retried it.
     */
    @Test
    void endToEnd_eventIsPersistedAcquiredProcessedAndMarkedProcessed() throws Exception {
        String rawPassword = "correctPassword";
        UserEntity user = UserTestBuilder.aUser()
                .withEmail("alice@e2e-pg-test.local")
                .withPasswordHash(passwordEncoder.encode(rawPassword))
                .build();
        user = userRepository.save(user);

        // 1. Persist the event via the production service path
        emailChangeService.createRequest(
                user.getId(),
                new EmailChangeRequestDto("alice-new@e2e-pg-test.local", rawPassword),
                "127.0.0.1"
        );

        // Email-change request row committed
        EmailChangeRequestEntity request = emailChangeRequestRepository
                .findActivePendingRequestByUserId(user.getId(), EmailChangeStatus.PENDING)
                .orElseThrow();
        assertThat(request.getNewEmail()).isEqualTo("alice-new@e2e-pg-test.local");

        // Outbox event committed
        List<OutboxEventEntity> stored = outboxEventRepository.findAll();
        assertThat(stored).hasSize(1);
        UUID eventId = stored.get(0).getId();
        assertThat(stored.get(0).getStatus()).isEqualTo(OutboxStatus.PENDING);

        // 2. Run one scheduler batch
        outboxScheduler.processOutboxBatch();

        // 3. Event must reach PROCESSED. Before the transaction-boundary
        //    fix the event was stuck in PROCESSING here because the
        //    REQUIRES_NEW processor transaction could not see the
        //    uncommitted acquisition UPDATE.
        await().atMost(Duration.ofSeconds(10))
                .pollInterval(Duration.ofMillis(200))
                .untilAsserted(() -> {
                    OutboxEventEntity reloaded = outboxEventRepository.findById(eventId).orElseThrow();
                    assertThat(reloaded.getStatus())
                            .as("Event %s should reach PROCESSED", eventId)
                            .isEqualTo(OutboxStatus.PROCESSED);
                });

        // 4. Post-conditions on the PROCESSED row
        OutboxEventEntity processed = outboxEventRepository.findById(eventId).orElseThrow();
        assertThat(processed.getStatus()).isEqualTo(OutboxStatus.PROCESSED);
        assertThat(processed.getProcessedAt()).isNotNull();
        // markAsProcessed clears ownership fields but also nulls
        // processing_started_at (see OutboxEventRepository.markAsProcessed).
        assertThat(processed.getProcessingStartedAt()).isNull();
        assertThat(processed.getProcessingToken()).isNull();
        assertThat(processed.getLeaseExpiresAt()).isNull();
        assertThat(processed.getNextRetryAt()).isNull();

        // Payload is still navigable JSONB (regression guard for the
        // earlier JSONB fix).
        JsonNode payload = objectMapper.readTree(processed.getPayload());
        assertThat(payload.get("newEmail").asText()).isEqualTo("alice-new@e2e-pg-test.local");
        assertThat(payload.get("token").asText()).isNotBlank();
    }

    /**
     * Inserts a synthetic outbox event directly, runs the scheduler once,
     * and asserts the event reaches PROCESSED. This isolates the
     * scheduler/processor from the EmailChangeService.
     */
    @Test
    void scheduler_acquiresAndProcessesSyntheticEvent() {
        UUID payloadEventId = UUID.randomUUID();
        DomainEvent event = new EmailChangeRequestedPayload(
                payloadEventId,
                Instant.parse("2024-06-01T12:00:00Z"),
                42L,
                "old@e2e-pg-test.local",
                "new@e2e-pg-test.local",
                "raw-token-xyz"
        );

        outboxService.append("User", "42", List.of(event));
        List<OutboxEventEntity> persisted = outboxEventRepository.findAll();
        assertThat(persisted).hasSize(1);
        UUID rowId = persisted.get(0).getId();
        assertThat(rowId).isNotEqualTo(payloadEventId);

        outboxScheduler.processOutboxBatch();

        await().atMost(Duration.ofSeconds(10))
                .pollInterval(Duration.ofMillis(200))
                .untilAsserted(() -> {
                    OutboxEventEntity reloaded = outboxEventRepository.findById(rowId).orElseThrow();
                    assertThat(reloaded.getStatus())
                            .as("Event %s should reach PROCESSED", rowId)
                            .isEqualTo(OutboxStatus.PROCESSED);
                });
    }
}
