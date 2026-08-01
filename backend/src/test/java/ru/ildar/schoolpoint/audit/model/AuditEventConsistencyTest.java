package ru.ildar.schoolpoint.audit.model;

import org.junit.jupiter.api.Test;

import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Guards the OFFICIAL audit-event naming standard (see audit-event-types.yaml).
 *
 * <p>Invariants:
 * <ul>
 *   <li>every FAILED event resolves to a distinct SUCCESS counterpart;</li>
 *   <li>every SUCCESS event has a FAILED counterpart;</li>
 *   <li>STANDALONE events (list mirrored from the YAML) have no pair.</li>
 * </ul>
 *
 * <p>Terminal catch-all failures ({@code IMPORT_FAILED}, {@code OPERATION_FAILED})
 * are STANDALONE by convention despite the {@code _FAILED} suffix.
 */
class AuditEventConsistencyTest {

    /** Mirrors the STANDALONE list from audit-event-types.yaml. */
    private static final Set<AuditEventType> STANDALONE = Set.of(
            AuditEventType.ACCESS_DENIED,
            AuditEventType.AUTHENTICATION_REQUIRED,
            AuditEventType.DELEGATION_RULE_CREATE_DENIED,
            AuditEventType.DELEGATION_RULE_REMOVE_DENIED,
            AuditEventType.IMPORT_FAILED,
            AuditEventType.JWT_TOKEN_EXPIRED,
            AuditEventType.JWT_TOKEN_INVALID,
            AuditEventType.JWT_TOKEN_MISSING,
            AuditEventType.LOGOUT,
            AuditEventType.OPERATION_FAILED,
            AuditEventType.PERMISSION_EXPIRED,
            AuditEventType.REFRESH_TOKEN_INVALID,
            AuditEventType.SYSTEM_HEALTH_CRITICAL,
            AuditEventType.SYSTEM_HEALTH_WARNING,
            AuditEventType.SYSTEM_SHUTDOWN,
            AuditEventType.SYSTEM_STARTUP
    );

    @Test
    void everyFailedEventResolvesToADistinctSuccess() {
        for (AuditEventType type : AuditEventType.values()) {
            if (!type.isFailedType()) {
                continue;
            }
            if (STANDALONE.contains(type)) {
                continue;
            }
            AuditEventType success = AuditEventTypes.correspondingSuccessType(type);
            assertThat(success)
                    .as(type + " must resolve to a distinct SUCCESS counterpart")
                    .isNotEqualTo(type);
            assertThat(success.isFailedType())
                    .as(type + " must resolve to a SUCCESS, not a FAILED event")
                    .isFalse();
        }
    }

    @Test
    void everySuccessEventHasAFailedCounterpart() {
        for (AuditEventType type : AuditEventType.values()) {
            if (type.isFailedType() || STANDALONE.contains(type)) {
                continue;
            }
            assertThat(AuditEventTypes.hasFailedEventType(type))
                    .as(type + " must have a FAILED counterpart")
                    .isTrue();
        }
    }

    @Test
    void standaloneEventsHaveNoPair() {
        for (AuditEventType type : STANDALONE) {
            if (type.isFailedType()) {
                // terminal catch-alls resolve to themselves
                assertThat(AuditEventTypes.correspondingSuccessType(type)).isEqualTo(type);
                continue;
            }
            assertThat(AuditEventTypes.hasFailedEventType(type))
                    .as(type + " must be STANDALONE without a FAILED counterpart")
                    .isFalse();
        }
    }
}
