package ru.ildar.schoolpoint.auth.service;

import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.auth.model.PasswordChangeActor;
import ru.ildar.schoolpoint.auth.model.PasswordChangeReason;
import ru.ildar.schoolpoint.auth.policy.PasswordPolicyResolver;
import ru.ildar.schoolpoint.auth.policy.PasswordPolicyType;
import ru.ildar.schoolpoint.user.entity.UserEntity;

import java.time.Clock;
import java.time.Instant;
import java.util.Set;

/**
 * Orchestrates password-change operations inside the password subsystem.
 *
 * <p>Every scenario follows the same internal sequence:
 * <ol>
 *   <li><b>Policy</b> — the applicable {@link PasswordPolicy} is validated.
 *       This cannot be bypassed by callers.</li>
 *   <li><b>History</b> — the previous hash is snapshotted (when enabled).</li>
 *   <li><b>Mutation</b> — the domain entity is mutated via the only permitted
 *       entity methods ({@code updatePassword}, {@code adminResetPassword},
 *       {@code requirePasswordChange}).</li>
 *   <li><b>Audit</b> — the corresponding {@code PASSWORD_*} event is recorded
 *       via {@link PasswordAuditService}.</li>
 * </ol>
 *
 * <h2>Transactional contract</h2>
 * <p>This service performs <b>domain logic only</b> — it never calls
 * {@code repository.save()}. Persistence is the responsibility of the calling
 * service, which must invoke these methods <b>within an active transaction</b>
 * (all production callers are {@code @Transactional}). Within that transaction,
 * history recording and the entity mutation are atomic: any failure rolls back
 * the whole operation.
 *
 * <p>Audit events are published through Spring's {@code ApplicationEventPublisher}
 * and persisted <b>after commit</b> in a dedicated transaction (outbox-style,
 * {@code TransactionalEventListener(AFTER_COMMIT) + REQUIRES_NEW}). A password
 * change and its audit record therefore cannot be partially committed.
 */
@Service
public class PasswordWorkflowService {

    private static final Set<PasswordChangeReason> SELF_CHANGE_REASONS =
            Set.of(PasswordChangeReason.USER_CHANGE, PasswordChangeReason.PASSWORD_ROTATED);
    private static final Set<PasswordChangeReason> FORCE_CHANGE_REASONS =
            Set.of(PasswordChangeReason.PASSWORD_ROTATED, PasswordChangeReason.PASSWORD_EXPIRED);

    private final PasswordEncoderFacade encoderFacade;
    private final PasswordPolicyResolver policyResolver;
    private final PasswordAuditService auditService;
    private final PasswordHistoryRecorder historyRecorder;
    private final Clock clock;

    public PasswordWorkflowService(PasswordEncoderFacade encoderFacade,
                                   PasswordPolicyResolver policyResolver,
                                   PasswordAuditService auditService,
                                   PasswordHistoryRecorder historyRecorder,
                                   Clock clock) {
        this.encoderFacade = encoderFacade;
        this.policyResolver = policyResolver;
        this.auditService = auditService;
        this.historyRecorder = historyRecorder;
        this.clock = clock;
    }

    // ──────────────────────────────────────────────
    // Policy validation (no audit, no mutation)
    // ──────────────────────────────────────────────

    public void validateUserPassword(String rawPassword) {
        policyResolver.resolve(PasswordPolicyType.USER).validate(rawPassword);
    }

    public void validateAdminPassword(String rawPassword) {
        policyResolver.resolve(PasswordPolicyType.ADMIN).validate(rawPassword);
    }

    // ──────────────────────────────────────────────
    // Change scenarios
    // ──────────────────────────────────────────────

    /**
     * The user changes their own password (regular change or mandatory rotation).
     * Sets {@code mustChangePassword=false}.
     *
     * @param reason must be {@link PasswordChangeReason#USER_CHANGE} or
     *               {@link PasswordChangeReason#PASSWORD_ROTATED}
     */
    public void changePasswordByUser(UserEntity user, String rawNewPassword,
                                     PasswordChangeReason reason, PasswordChangeActor actor) {
        requireReason(reason, SELF_CHANGE_REASONS);
        validateUserPassword(rawNewPassword);
        applyChange(user, encoderFacade.encode(rawNewPassword), false, reason, actor);
        auditService.record(reason, user, actor);
    }

    /**
     * An administrator resets a user's password.
     * Sets {@code mustChangePassword} to {@code temporaryPassword}.
     *
     * @param reason           must be {@link PasswordChangeReason#ADMIN_RESET}
     * @param temporaryPassword whether the new password is temporary (the user
     *                          must change it on next login)
     */
    public void adminResetPassword(UserEntity user, String rawNewPassword, PasswordChangeReason reason,
                                   boolean temporaryPassword, PasswordChangeActor actor) {
        requireReason(reason, Set.of(PasswordChangeReason.ADMIN_RESET));
        validateUserPassword(rawNewPassword);
        applyChange(user, encoderFacade.encode(rawNewPassword), temporaryPassword, reason, actor);
        auditService.record(reason, user, actor);
    }

    /**
     * The user sets their initial password while activating an account.
     * Sets {@code mustChangePassword=false}.
     */
    public void activatePassword(UserEntity user, String rawNewPassword, PasswordChangeActor actor) {
        validateUserPassword(rawNewPassword);
        applyChange(user, encoderFacade.encode(rawNewPassword), false, PasswordChangeReason.ACTIVATION, actor);
        auditService.record(PasswordChangeReason.ACTIVATION, user, actor);
    }

    /**
     * Marks that a password must be changed (no hash change).
     *
     * <p>Idempotent: if {@code mustChangePassword} is already {@code true}, the
     * call is a no-op (no mutation, no audit).
     *
     * @param reason must be {@link PasswordChangeReason#PASSWORD_ROTATED} or
     *               {@link PasswordChangeReason#PASSWORD_EXPIRED}
     */
    public void requirePasswordChange(UserEntity user, PasswordChangeReason reason, PasswordChangeActor actor) {
        requireReason(reason, FORCE_CHANGE_REASONS);
        if (user.isMustChangePassword()) {
            return;
        }
        user.requirePasswordChange();
        auditService.record(reason, user, actor);
    }

    /**
     * Marks an expired password as requiring change.
     *
     * <p><b>Idempotency contract:</b> this method may be invoked any number of
     * times with the same result. The mutation and the {@code PASSWORD_EXPIRED}
     * audit occur only once — when {@code mustChangePassword} is {@code false}.
     * Otherwise it is a strict no-op.
     */
    public void markPasswordExpired(UserEntity user, PasswordChangeActor actor) {
        if (user.isMustChangePassword()) {
            return;
        }
        user.requirePasswordChange();
        auditService.record(PasswordChangeReason.PASSWORD_EXPIRED, user, actor);
    }

    // ──────────────────────────────────────────────
    // Internals
    // ──────────────────────────────────────────────

    private void applyChange(UserEntity user, String newPasswordHash, boolean requireChange,
                             PasswordChangeReason reason, PasswordChangeActor actor) {
        Instant now = clock.instant();
        historyRecorder.record(user, user.getPasswordHash(), reason, actor, now);
        if (requireChange) {
            user.adminResetPassword(newPasswordHash, now);
        } else {
            user.updatePassword(newPasswordHash, now);
        }
    }

    private static void requireReason(PasswordChangeReason reason, Set<PasswordChangeReason> allowed) {
        if (!allowed.contains(reason)) {
            throw new IllegalArgumentException(
                    "Illegal password change reason " + reason + " for this scenario");
        }
    }
}
