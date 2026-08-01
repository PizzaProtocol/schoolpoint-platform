package ru.ildar.schoolpoint.auth.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.auth.model.PasswordChangeActor;
import ru.ildar.schoolpoint.auth.model.PasswordChangeReason;
import ru.ildar.schoolpoint.auth.policy.PasswordPolicyResolver;
import ru.ildar.schoolpoint.auth.policy.PasswordPolicyType;
import ru.ildar.schoolpoint.auth.policy.StandardPasswordPolicy;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.entity.UserTestBuilder;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PasswordWorkflowServiceTest {

    private static final Instant NOW = Instant.parse("2025-01-01T00:00:00Z");
    private static final PasswordChangeActor ACTOR =
            new PasswordChangeActor(10L, "user10");
    private static final String NEW_PASSWORD = "NewPass123!";

    @Mock private PasswordEncoderFacade encoderFacade;
    @Mock private PasswordPolicyResolver policyResolver;
    @Mock private PasswordAuditService auditService;
    @Mock private PasswordHistoryRecorder historyRecorder;

    private PasswordWorkflowService workflow;
    private UserEntity user;

    @BeforeEach
    void setUp() {
        workflow = new PasswordWorkflowService(
                encoderFacade, policyResolver, auditService, historyRecorder,
                Clock.fixed(NOW, ZoneOffset.UTC));
        user = UserTestBuilder.aUser().withId(1L).withUsername("user").build();
        lenient().when(policyResolver.resolve(PasswordPolicyType.USER))
                .thenReturn(new StandardPasswordPolicy());
        lenient().when(encoderFacade.encode(NEW_PASSWORD)).thenReturn("$2a$10$newHash");
    }

    @Test
    void changePasswordByUser_appliesChangeAndAudits() {
        workflow.changePasswordByUser(user, NEW_PASSWORD, PasswordChangeReason.USER_CHANGE, ACTOR);

        assertThat(user.getPasswordHash()).isEqualTo("$2a$10$newHash");
        assertThat(user.getTokenVersion()).isEqualTo(1L);
        assertThat(user.getPasswordChangedAt()).isEqualTo(NOW);
        assertThat(user.isMustChangePassword()).isFalse();

        verify(historyRecorder).record(eq(user), any(), eq(PasswordChangeReason.USER_CHANGE), eq(ACTOR), eq(NOW));
        verify(auditService).record(PasswordChangeReason.USER_CHANGE, user, ACTOR);
    }

    @Test
    void changePasswordByUser_rejectsNonSelfChangeReason() {
        assertThatThrownBy(() ->
                workflow.changePasswordByUser(user, NEW_PASSWORD, PasswordChangeReason.ACTIVATION, ACTOR))
                .isInstanceOf(IllegalArgumentException.class);
        verify(auditService, never()).record(any(), any(), any());
        assertThat(user.getPasswordHash()).isNotEqualTo("$2a$10$newHash");
    }

    @Test
    void changePasswordByUser_policyViolation_abortsBeforeMutation() {
        assertThatThrownBy(() ->
                workflow.changePasswordByUser(user, "short", PasswordChangeReason.USER_CHANGE, ACTOR))
                .isInstanceOf(BusinessException.class);

        verify(historyRecorder, never()).record(any(), any(), any(), any(), any());
        verify(auditService, never()).record(any(), any(), any());
        assertThat(user.getTokenVersion()).isEqualTo(0L);
    }

    @Test
    void adminResetPassword_temporary_setsMustChangePassword() {
        workflow.adminResetPassword(user, NEW_PASSWORD, PasswordChangeReason.ADMIN_RESET, true, ACTOR);

        assertThat(user.getPasswordHash()).isEqualTo("$2a$10$newHash");
        assertThat(user.getTokenVersion()).isEqualTo(1L);
        assertThat(user.getPasswordChangedAt()).isEqualTo(NOW);
        assertThat(user.isMustChangePassword()).isTrue();
        verify(auditService).record(PasswordChangeReason.ADMIN_RESET, user, ACTOR);
    }

    @Test
    void adminResetPassword_permanent_clearsMustChangePassword() {
        user.requirePasswordChange();
        workflow.adminResetPassword(user, NEW_PASSWORD, PasswordChangeReason.ADMIN_RESET, false, ACTOR);

        assertThat(user.isMustChangePassword()).isFalse();
        assertThat(user.getTokenVersion()).isEqualTo(1L);
    }

    @Test
    void activatePassword_clearsMustChangePasswordAndAudits() {
        user.requirePasswordChange();
        workflow.activatePassword(user, NEW_PASSWORD, ACTOR);

        assertThat(user.isMustChangePassword()).isFalse();
        assertThat(user.getTokenVersion()).isEqualTo(1L);
        verify(auditService).record(PasswordChangeReason.ACTIVATION, user, ACTOR);
    }

    @Test
    void markPasswordExpired_isIdempotent() {
        workflow.markPasswordExpired(user, ACTOR);
        assertThat(user.isMustChangePassword()).isTrue();
        verify(auditService).record(PasswordChangeReason.PASSWORD_EXPIRED, user, ACTOR);

        workflow.markPasswordExpired(user, ACTOR);
        verify(auditService).record(PasswordChangeReason.PASSWORD_EXPIRED, user, ACTOR);
    }

    @Test
    void requirePasswordChange_skipsWhenAlreadySet() {
        user.requirePasswordChange();
        workflow.requirePasswordChange(user, PasswordChangeReason.PASSWORD_ROTATED, ACTOR);
        verify(auditService, never()).record(any(), any(), any());
    }

    @Test
    void requirePasswordChange_rejectsUserChangeReason() {
        assertThatThrownBy(() ->
                workflow.requirePasswordChange(user, PasswordChangeReason.USER_CHANGE, ACTOR))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
