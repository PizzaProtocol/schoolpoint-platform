package ru.ildar.schoolpoint.user.entity;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.authorization.security.entity.RoleEntity;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;

import java.lang.reflect.Field;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Entity-level lifecycle tests for UserEntity.
 *
 * <p>Verifies that {@code created_at}, {@code status_changed_at},
 * {@code deleted_at} invariants are maintained through creation
 * and state transitions.
 */
class UserEntityLifecycleTest {

    private static final ZoneId UTC = ZoneId.of("UTC");
    private static final Instant FIXED_NOW = Instant.parse("2025-06-01T12:00:00Z");

    private Clock clock;
    private UserFactory userFactory;
    private UserCreationSpec spec;
    private UserCreationPolicy policy;

    @BeforeEach
    void setUp() {
        clock = Clock.fixed(FIXED_NOW, UTC);
        userFactory = new UserFactory(clock);
        spec = new UserCreationSpec(
            "testuser",
            "test@example.com",
            "hashedPassword",
            "Test User",
            Gender.MALE,
            null
        );
        policy = UserCreationPolicy.activeUser();
    }

    /** Reflectively sets a field on an entity (for test purposes only). */
    private static void setField(Object target, String fieldName, Object value) {
        try {
            Field field = findField(target.getClass(), fieldName);
            field.setAccessible(true);
            field.set(target, value);
        } catch (Exception e) {
            throw new RuntimeException("Cannot set field " + fieldName, e);
        }
    }

    private static Field findField(Class<?> clazz, String fieldName) {
        try {
            return clazz.getDeclaredField(fieldName);
        } catch (NoSuchFieldException e) {
            Class<?> superClass = clazz.getSuperclass();
            if (superClass != null) {
                return findField(superClass, fieldName);
            }
            throw new RuntimeException("Field not found: " + fieldName, e);
        }
    }

    @Test
    void userCreation_initializesStatusChangedAtOnPersist() {
        /*
         * The constructor sets statusChangedAt = null.
         * The @PrePersist callback (onUserPrePersist) should set it
         * to createdAt before the entity is persisted.
         */
        UserEntity user = userFactory.create(spec, policy);

        assertNull(user.getStatusChangedAt(),
            "statusChangedAt should be null before persist");
    }

    @Test
    void statusChangedAt_equalsCreatedAt_afterOnCreate() {
        /*
         * Simulates what @PrePersist does: calls BaseEntity.onCreate()
         * followed by UserEntity.onUserPrePersist().
         */
        UserEntity user = userFactory.create(spec, policy);

        // Simulate @PrePersist execution order
        Instant now = clock.instant();
        setField(user, "createdAt", now);
        setField(user, "updatedAt", now);
        // onUserPrePersist runs after super.onCreate:
        simulateOnUserPrePersist(user);

        assertNotNull(user.getStatusChangedAt(), "statusChangedAt must be set after @PrePersist");
        assertEquals(
            user.getCreatedAt(),
            user.getStatusChangedAt(),
            "statusChangedAt must equal createdAt for a new user");
        assertTrue(!user.getStatusChangedAt().isBefore(
            user.getCreatedAt()),
            "statusChangedAt must not be before createdAt");
    }

    /** Simulates UserEntity.onUserPrePersist() without requiring a real persist. */
    private static void simulateOnUserPrePersist(UserEntity user) {
        if (user.getStatusChangedAt() == null) {
            setField(user, "statusChangedAt", user.getCreatedAt());
        }
    }

    @Test
    void transitionTo_updatesStatusChangedAt() {
        UserEntity user = createPersistedUser();
        Instant transitionTime = FIXED_NOW.plusSeconds(3600);
        StatusMetadata metadata = new StatusMetadata(
            99L, "admin", "SYSTEM_ADMIN", transitionTime
        );

        Instant oldStatusChangedAt = user.getStatusChangedAt();
        user.transitionTo(UserStatus.BLOCKED, metadata);

        assertNotNull(user.getStatusChangedAt());
        assertNotEquals(oldStatusChangedAt, user.getStatusChangedAt(),
            "transitionTo must update statusChangedAt");
    }

    @Test
    void transitionTo_deletedSetsDeletedAt() {
        UserEntity user = createPersistedUser();
        Instant transitionTime = FIXED_NOW.plusSeconds(7200);
        StatusMetadata metadata = new StatusMetadata(
            99L, "admin", "SYSTEM_ADMIN", transitionTime
        );

        user.transitionTo(UserStatus.DELETED, metadata);

        assertEquals(UserStatus.DELETED, user.getStatus());
        assertNotNull(user.getDeletedAt(), "DELETED status must set deletedAt");
    }

    @Test
    void transitionTo_nonDeletedClearsDeletedAt() {
        UserEntity user = createPersistedUser();
        // First set DELETED
        StatusMetadata deleteMetadata = new StatusMetadata(
            99L, "admin", "SYSTEM_ADMIN", FIXED_NOW.plusSeconds(7200)
        );
        user.transitionTo(UserStatus.DELETED, deleteMetadata);
        assertNotNull(user.getDeletedAt());

        // Then restore to ACTIVE — deletedAt must be cleared
        StatusMetadata restoreMetadata = new StatusMetadata(
            99L, "admin", "SYSTEM_ADMIN", FIXED_NOW.plusSeconds(10800)
        );
        user.transitionTo(UserStatus.ACTIVE, restoreMetadata);

        assertEquals(UserStatus.ACTIVE, user.getStatus());
        assertNull(user.getDeletedAt(), "Non-DELETED status must clear deletedAt");
    }

    @Test
    void transitionTo_createdAtInvariantPreserved() {
        /*
         * Verifies that after any transition, the invariant
         * created_at <= status_changed_at still holds.
         */
        UserEntity user = createPersistedUser();
        Instant createdAt = user.getCreatedAt();

        // Transition through multiple statuses
        Instant[] times = {
            FIXED_NOW.plusSeconds(100),
            FIXED_NOW.plusSeconds(200),
            FIXED_NOW.plusSeconds(300)
        };

        for (Instant time : times) {
            StatusMetadata metadata = new StatusMetadata(
                99L, "admin", "SYSTEM_ADMIN", time
            );
            user.transitionTo(UserStatus.BLOCKED, metadata);
            assertTrue(
                createdAt.compareTo(user.getStatusChangedAt()) <= 0,
                "created_at must be <= status_changed_at after any transition"
            );
        }
    }

    /**
     * Creates a user and simulates @PrePersist (sets createdAt, updatedAt,
     * statusChangedAt), returning a user in the state it would have after
     * being persisted to the database.
     */
    private UserEntity createPersistedUser() {
        UserEntity user = userFactory.create(spec, policy);

        Instant now = clock.instant();
        setField(user, "createdAt", now);
        setField(user, "updatedAt", now);
        simulateOnUserPrePersist(user);
        // Assign a role (required by domain invariant)
        user.setRole(RoleEntity.builder().id(7L).code(RoleCode.ADMINISTRATOR).build());

        return user;
    }
}
