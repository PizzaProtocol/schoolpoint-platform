package ru.ildar.schoolpoint.audit.model;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Verifies that every password audit event forms a predictable SUCCESS/FAILED
 * pair through {@link AuditEventTypes}. The convention is defined by the suffix
 * rules: SUCCESS is the past-participle form, FAILED is {@code verbStem + "_FAILED"}
 * (RESET stays RESET).
 */
class PasswordAuditEventPairingTest {

    private static void assertPair(AuditEventType success, AuditEventType failed) {
        assertThat(AuditEventTypes.hasFailedEventType(success))
                .as(success + " must have a FAILED counterpart")
                .isTrue();
        assertThat(AuditEventTypes.failedEventType(success))
                .as("FAILED counterpart of " + success)
                .isEqualTo(failed);
        assertThat(AuditEventTypes.correspondingSuccessType(failed))
                .as("SUCCESS counterpart of " + failed)
                .isEqualTo(success);
    }

    @Test
    void passwordChange_pairIsPredictable() {
        assertPair(AuditEventType.PASSWORD_CHANGED, AuditEventType.PASSWORD_CHANGE_FAILED);
    }

    @Test
    void passwordResetByAdmin_pairIsPredictable() {
        assertPair(AuditEventType.PASSWORD_RESET_BY_ADMIN, AuditEventType.PASSWORD_RESET_BY_ADMIN_FAILED);
    }

    @Test
    void passwordActivated_pairIsPredictable() {
        assertPair(AuditEventType.PASSWORD_ACTIVATED, AuditEventType.PASSWORD_ACTIVATE_FAILED);
    }

    @Test
    void passwordRotated_pairIsPredictable() {
        assertPair(AuditEventType.PASSWORD_ROTATED, AuditEventType.PASSWORD_ROTATE_FAILED);
    }

    @Test
    void passwordExpired_pairIsPredictable() {
        assertPair(AuditEventType.PASSWORD_EXPIRED, AuditEventType.PASSWORD_EXPIRE_FAILED);
    }
}
