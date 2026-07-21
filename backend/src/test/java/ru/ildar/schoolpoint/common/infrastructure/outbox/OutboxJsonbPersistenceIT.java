package ru.ildar.schoolpoint.common.infrastructure.outbox;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import ru.ildar.schoolpoint.auth.dto.EmailChangeRequestDto;
import ru.ildar.schoolpoint.auth.entity.EmailChangeStatus;
import ru.ildar.schoolpoint.auth.event.outbox.EmailChangeRequestedPayload;
import ru.ildar.schoolpoint.auth.repository.EmailChangeRequestRepository;
import ru.ildar.schoolpoint.auth.service.EmailChangeService;
import ru.ildar.schoolpoint.common.domain.event.DomainEvent;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.entity.UserTestBuilder;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * PostgreSQL-backed verification that the outbox {@code payload} column is
 * bound through Hibernate's JSON-aware {@code JdbcType} and committed as
 * native {@code jsonb}.
 *
 * <p>Reproduces and prevents the regression:
 * {@code ERROR: column "payload" is of type jsonb but expression is of type
 * character varying} that previously caused the email-change transaction to
 * roll back at commit time.
 *
 * <p>Each test method leaves the table empty so the suite is order-independent
 * and safe to run repeatedly.
 */
@SpringBootTest
@ActiveProfiles("postgres")
class OutboxJsonbPersistenceIT {

    @Autowired
    private OutboxService outboxService;

    @Autowired
    private OutboxEventRepository outboxEventRepository;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private EmailChangeService emailChangeService;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private EmailChangeRequestRepository emailChangeRequestRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @BeforeEach
    void cleanOutboxTable() {
        jdbcTemplate.update("DELETE FROM outbox_events");
        jdbcTemplate.update("DELETE FROM email_change_requests");
        jdbcTemplate.update("DELETE FROM users WHERE email LIKE '%@jsonb-pg-test.local'");
    }

    @AfterEach
    void cleanAfter() {
        jdbcTemplate.update("DELETE FROM outbox_events");
        jdbcTemplate.update("DELETE FROM email_change_requests");
        jdbcTemplate.update("DELETE FROM users WHERE email LIKE '%@jsonb-pg-test.local'");
    }

    /**
     * Direct persistence test: persist a synthetic outbox event with a JSON
     * payload and verify that the column type in PostgreSQL is JSONB, that
     * the value round-trips through JDBC, and that the column can be queried
     * with JSON operators.
     */
    @Test
    void outboxEvent_payloadIsPersistedAsJsonb() throws Exception {
        String json = "{\"eventId\":\"00000000-0000-0000-0000-000000000001\","
                + "\"occurredAt\":\"2024-01-01T00:00:00Z\","
                + "\"userId\":42,"
                + "\"currentEmail\":\"old@example.com\","
                + "\"newEmail\":\"new@example.com\","
                + "\"token\":\"secret-token\"}";
        UUID id = UUID.randomUUID();
        OutboxEventEntity event = new OutboxEventEntity(
                id,
                "User",
                "42",
                "EmailChangeRequestedPayload.v1",
                json,
                Instant.now()
        );

        outboxEventRepository.saveAndFlush(event);

        // 1. Row exists and is committed
        OutboxEventEntity reloaded = outboxEventRepository.findById(id).orElseThrow();
        JsonNode parsed = objectMapper.readTree(reloaded.getPayload());
        assertThat(parsed.get("newEmail").asText()).isEqualTo("new@example.com");
        assertThat(parsed.get("userId").asLong()).isEqualTo(42L);
        assertThat(parsed.get("token").asText()).isEqualTo("secret-token");
        assertThat(parsed.get("currentEmail").asText()).isEqualTo("old@example.com");
        assertThat(parsed.get("eventId").asText()).isEqualTo("00000000-0000-0000-0000-000000000001");

        // 2. Column type in PostgreSQL is jsonb
        String columnType = jdbcTemplate.queryForObject(
                "SELECT data_type FROM information_schema.columns "
                        + "WHERE table_name = 'outbox_events' AND column_name = 'payload'",
                String.class
        );
        assertThat(columnType).isEqualTo("jsonb");

        // 3. The stored value can be queried as JSON and the JSON
        //    operator (->>) returns the inner field, proving it is a real
        //    JSON document and not a quoted string.
        String newEmailFromDb = jdbcTemplate.queryForObject(
                "SELECT payload->>'newEmail' FROM outbox_events WHERE id = ?",
                String.class,
                id
        );
        assertThat(newEmailFromDb).isEqualTo("new@example.com");

        // 4. The fact that saveAndFlush() succeeded without
        //    "column ... is of type jsonb but expression is of type
        //    character varying" proves Hibernate bound the String value
        //    through the JSON-aware JdbcType.
    }

    /**
     * Verifies that the EmailChangeRequestedPayload (the actual event class
     * the production flow uses) survives a full serialize → JPA save → JDBC
     * read cycle and is still a navigable JSON document in the database.
     */
    @Test
    void emailChangeRequestedPayload_roundTripsAsJsonb() throws Exception {
        UUID id = UUID.randomUUID();
        DomainEvent event = new EmailChangeRequestedPayload(
                id,
                Instant.parse("2024-06-01T12:00:00Z"),
                7L,
                "old@schoolpoint.local",
                "new@schoolpoint.local",
                "raw-verification-token"
        );

        outboxService.append("User", "7", List.of(event));

        OutboxEventEntity stored = outboxEventRepository.findAll().stream()
                .filter(e -> "EmailChangeRequestedPayload.v1".equals(e.getEventType()))
                .findFirst()
                .orElseThrow();

        JsonNode payload = objectMapper.readTree(stored.getPayload());
        assertThat(payload.get("userId").asLong()).isEqualTo(7L);
        assertThat(payload.get("newEmail").asText()).isEqualTo("new@schoolpoint.local");
        assertThat(payload.get("token").asText()).isEqualTo("raw-verification-token");

        // The column must still be JSONB after a JPA-managed insert.
        String type = jdbcTemplate.queryForObject(
                "SELECT data_type FROM information_schema.columns "
                        + "WHERE table_name = 'outbox_events' AND column_name = 'payload'",
                String.class
        );
        assertThat(type).isEqualTo("jsonb");
    }

    /**
     * End-to-end test: invoking EmailChangeService.createRequest must commit
     * both the email_change_requests row and the corresponding outbox event
     * with a JSONB payload. This is the exact path that returned HTTP 500
     * before the fix.
     */
    @Test
    void createEmailChangeRequest_commitsOutboxEventWithJsonbPayload() {
        String rawPassword = "correctPassword";
        UserEntity user = UserTestBuilder.aUser()
                .withEmail("alice@jsonb-pg-test.local")
                .withPasswordHash(passwordEncoder.encode(rawPassword))
                .build();
        user = userRepository.save(user);

        emailChangeService.createRequest(
                user.getId(),
                new EmailChangeRequestDto("alice-new@jsonb-pg-test.local", rawPassword),
                "127.0.0.1"
        );

        // 1. Email change request row is committed
        Optional<ru.ildar.schoolpoint.auth.entity.EmailChangeRequestEntity> pending =
                emailChangeRequestRepository.findActivePendingRequestByUserId(
                        user.getId(), EmailChangeStatus.PENDING);
        assertThat(pending).isPresent();
        assertThat(pending.get().getNewEmail()).isEqualTo("alice-new@jsonb-pg-test.local");

        // 2. Outbox event is committed and the payload is JSONB
        List<OutboxEventEntity> events = outboxEventRepository.findAll();
        assertThat(events).hasSize(1);

        OutboxEventEntity stored = events.get(0);
        assertThat(stored.getEventType()).isEqualTo("EmailChangeRequestedPayload.v1");
        assertThat(stored.getAggregateId()).isEqualTo(user.getId().toString());
        assertThat(stored.getStatus()).isEqualTo(OutboxStatus.PENDING);

        // 3. JSONB semantics hold for the production-emitted payload
        String token = jdbcTemplate.queryForObject(
                "SELECT payload->>'token' FROM outbox_events WHERE id = ?",
                String.class,
                stored.getId()
        );
        assertThat(token).isNotBlank();

        String newEmail = jdbcTemplate.queryForObject(
                "SELECT payload->>'newEmail' FROM outbox_events WHERE id = ?",
                String.class,
                stored.getId()
        );
        assertThat(newEmail).isEqualTo("alice-new@jsonb-pg-test.local");
    }
}
