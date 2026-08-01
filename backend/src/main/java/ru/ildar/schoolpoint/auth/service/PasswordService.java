package ru.ildar.schoolpoint.auth.service;

import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.auth.model.PasswordChangeActor;
import ru.ildar.schoolpoint.auth.model.PasswordChangeReason;
import ru.ildar.schoolpoint.user.entity.UserEntity;

/**
 * Public facade of the password subsystem.
 *
 * <p>This is the <b>single entry point</b> for every password-related operation
 * in the application:
 * <ul>
 *   <li>hashing and verification ({@link #createPasswordHash}, {@link #matches})</li>
 *   <li>policy validation ({@link #validateUserPassword}, {@link #validateAdminPassword})</li>
 *   <li>all change scenarios ({@link #changePasswordByUser}, {@link #adminResetPassword},
 *       {@link #activatePassword})</li>
 *   <li>forced-change state ({@link #requirePasswordChange}, {@link #markPasswordExpired})</li>
 * </ul>
 *
 * <p>The facade delegates to {@link PasswordWorkflowService} and contains no
 * business logic of its own. External services must depend on this class only —
 * never on {@code PasswordEncoder}, concrete policies, audit, or history.
 *
 * <p><b>Note:</b> the facade never persists {@link UserEntity}. Callers are
 * responsible for saving within their own transaction.
 */
@Service
public class PasswordService {

    private final PasswordEncoderFacade encoderFacade;
    private final PasswordWorkflowService workflow;

    public PasswordService(PasswordEncoderFacade encoderFacade,
                           PasswordWorkflowService workflow) {
        this.encoderFacade = encoderFacade;
        this.workflow = workflow;
    }

    // ──────────────────────────────────────────────
    // Creation support — no audit (creation is not a password change)
    // ──────────────────────────────────────────────

    /**
     * Hashes a password for a newly created account. No policy validation and
     * no audit — the audit decision belongs to the scenario.
     */
    public String createPasswordHash(String rawPassword) {
        return encoderFacade.encode(rawPassword);
    }

    // ──────────────────────────────────────────────
    // Verification / policy — no audit
    // ──────────────────────────────────────────────

    public boolean matches(String rawPassword, String passwordHash) {
        return encoderFacade.matches(rawPassword, passwordHash);
    }

    public void validateUserPassword(String rawPassword) {
        workflow.validateUserPassword(rawPassword);
    }

    public void validateAdminPassword(String rawPassword) {
        workflow.validateAdminPassword(rawPassword);
    }

    // ──────────────────────────────────────────────
    // Change scenarios — mandatory audit
    // ──────────────────────────────────────────────

    public void changePasswordByUser(UserEntity user, String rawNewPassword,
                                     PasswordChangeReason reason, PasswordChangeActor actor) {
        workflow.changePasswordByUser(user, rawNewPassword, reason, actor);
    }

    public void adminResetPassword(UserEntity user, String rawNewPassword, PasswordChangeReason reason,
                                   boolean temporaryPassword, PasswordChangeActor actor) {
        workflow.adminResetPassword(user, rawNewPassword, reason, temporaryPassword, actor);
    }

    public void activatePassword(UserEntity user, String rawNewPassword, PasswordChangeActor actor) {
        workflow.activatePassword(user, rawNewPassword, actor);
    }

    public void requirePasswordChange(UserEntity user, PasswordChangeReason reason, PasswordChangeActor actor) {
        workflow.requirePasswordChange(user, reason, actor);
    }

    public void markPasswordExpired(UserEntity user, PasswordChangeActor actor) {
        workflow.markPasswordExpired(user, actor);
    }
}
