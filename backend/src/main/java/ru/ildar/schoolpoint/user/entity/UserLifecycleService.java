package ru.ildar.schoolpoint.user.entity;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.user.entity.UserStatus;
import ru.ildar.schoolpoint.user.exception.CannotDeleteLastSystemAdminException;
import ru.ildar.schoolpoint.user.repository.UserRepository;
import ru.ildar.schoolpoint.user.repository.UserStatusHistoryRepository;
import ru.ildar.schoolpoint.user.service.AdministratorIntegrityService;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.EnumMap;
import java.util.EnumSet;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

import ru.ildar.schoolpoint.audit.annotation.AuditExempt;

/**
 * Centralized owner of user lifecycle state transitions.
 *
 * <p>This service is the ONLY place that performs lifecycle transitions.
 * It enforces the allowed transition graph, updates audit metadata on the
 * {@link UserEntity}, and appends an immutable {@link UserStatusHistory}
 * entry. All callers must go through this service; direct mutation of user
 * lifecycle state outside this service is considered a bug.
 *
 * <p>Allowed transitions:
 * <pre>
 *   PENDING_EMAIL_VERIFICATION -&gt; ACTIVE, DELETED
 *   ACTIVE                      -&gt; BLOCKED, DELETED
 *   BLOCKED                     -&gt; ACTIVE, DELETED
 *   DELETED                     -&gt; ACTIVE
 * </pre>
 *
 * <p>The {@link #administrativeActivate} method transitions BLOCKED users to ACTIVE.
 *
 * <p>Lifecycle policy notes:
 * <ul>
 *   <li>Deleted accounts permanently reserve their identifiers (email,
 *       username). The repository continues to see them via the raw
 *       {@code findBy*IgnoreCase} accessors used by uniqueness checks.</li>
 *   <li>Deleted accounts cannot authenticate; non-deleted accessors hide
 *       them.</li>
 *   <li>{@code PENDING_EMAIL_VERIFICATION} is only meaningful for users that
 *       have an email. Username-only (child) accounts skip this state and
 *       are created as {@code ACTIVE}.</li>
 * </ul>
 */
@AuditExempt(reason = "Covered by UserStatusService wrapper — audit is applied at caller level")
@Service
public class UserLifecycleService {

    static final Map<UserStatus, Set<UserStatus>> ALLOWED_TRANSITIONS;

    static {
        EnumMap<UserStatus, Set<UserStatus>> m = new EnumMap<>(UserStatus.class);
        m.put(UserStatus.PENDING_EMAIL_VERIFICATION,
                Set.copyOf(EnumSet.of(UserStatus.ACTIVE, UserStatus.DELETED)));
        m.put(UserStatus.ACTIVE,
                Set.copyOf(EnumSet.of(UserStatus.BLOCKED, UserStatus.DELETED)));
        m.put(UserStatus.BLOCKED,
                Set.copyOf(EnumSet.of(UserStatus.ACTIVE, UserStatus.DELETED)));
        m.put(UserStatus.DELETED, Set.copyOf(EnumSet.of(UserStatus.ACTIVE)));
        ALLOWED_TRANSITIONS = Map.copyOf(m);
    }

    private final UserRepository userRepository;
    private final UserStatusHistoryRepository historyRepository;
    private final AdministratorIntegrityService administratorIntegrityService;
    private final Clock clock;

    public UserLifecycleService(UserRepository userRepository,
                                UserStatusHistoryRepository historyRepository,
                                AdministratorIntegrityService administratorIntegrityService,
                                Clock clock) {
        this.userRepository = userRepository;
        this.historyRepository = historyRepository;
        this.administratorIntegrityService = administratorIntegrityService;
        this.clock = clock;
    }

    @Transactional
    public void block(UserEntity user, String reason, UserEntity actor) {
        transition(user, UserStatus.BLOCKED, reason, actor);
    }

    /**
     * Soft-delete a user. Sets status to DELETED and stamps {@code deletedAt}.
     * Identifiers remain in the row to preserve uniqueness reservations and
     * audit trails.
     *
     * @throws CannotDeleteLastSystemAdminException if attempting to delete the last SYSTEM_ADMIN
     */
    @Transactional
    public void softDelete(UserEntity user, String reason, UserEntity actor) {
        // Enforce business invariant: system must always have at least one SYSTEM_ADMIN
        administratorIntegrityService.ensureSystemAdminCanBeDeleted(user);
        transition(user, UserStatus.DELETED, reason, actor);
    }

    /**
     * Verifies email and transitions user from PENDING_EMAIL_VERIFICATION to ACTIVE.
     *
     * @param user the user to verify
     * @param reason the reason for verification
     * @param actor the actor performing the verification
     */
    @Transactional
    public void verifyEmail(UserEntity user, String reason, UserEntity actor) {
        if (user.getStatus() != UserStatus.PENDING_EMAIL_VERIFICATION) {
            throw new BusinessException("Email verification requires PENDING_EMAIL_VERIFICATION status");
        }
        transition(user, UserStatus.ACTIVE, reason, actor);
    }

    /**
     * Administratively activates a blocked user.
     *
     * @param user the user to activate
     * @param reason the reason for activation
     * @param actor the actor performing the activation
     */
    @Transactional
    public void administrativeActivate(UserEntity user, String reason, UserEntity actor) {
        if (user.getStatus() != UserStatus.BLOCKED) {
            throw new BusinessException("Administrative activation requires BLOCKED status");
        }
        transition(user, UserStatus.ACTIVE, reason, actor);
    }

    /**
     * Restores a soft-deleted user to ACTIVE status.
     *
     * @param user   the deleted user to restore
     * @param reason the reason for restoration
     * @param actor  the administrator performing the restoration
     */
    @Transactional
    public void restore(UserEntity user, String reason, UserEntity actor) {
        if (user.getStatus() != UserStatus.DELETED) {
            throw new BusinessException("User is not deleted");
        }
        administratorIntegrityService.ensureSystemAdminCanBeRestored(user);
        transition(user, UserStatus.ACTIVE, reason, actor);
    }

    private void transition(UserEntity user, UserStatus target, String reason, UserEntity actor) {
        transition(user, target, reason, actor, clock.instant());
    }

    private void transition(UserEntity user,
                            UserStatus target,
                            String reason,
                            UserEntity actor,
                            Instant when) {
        Objects.requireNonNull(user, "user must not be null");
        Objects.requireNonNull(target, "target must not be null");
        Objects.requireNonNull(when, "when must not be null");

        UserStatus current = user.getStatus();
        if (current == target) {
            // Idempotent no-op; do not write audit churn for redundant calls.
            return;
        }
        Set<UserStatus> allowed = ALLOWED_TRANSITIONS.get(current);
        if (allowed == null) {
            throw new IllegalStateException(
                    "No transition policy defined for status: " + current);
        }
        if (!allowed.contains(target)) {
            throw new BusinessException(
                    "Illegal user status transition: " + current + " -> " + target);
        }

        // Capture current status BEFORE mutation for audit integrity
        UserStatus previousStatus = current;

        // Extract actor information for immutable audit snapshot.
        // Callers are responsible for loading actor with role before passing it in.
        Long actorId = actor != null ? actor.getId() : null;
        String actorUsername = actor != null ? actor.getUsername() : null;
        String actorRole = null;
        if (actor != null
            && actor.getRole() != null
            && actor.getRole().getCode() != null) {
            actorRole = actor.getRole().getCode().name();
        }

        // Delegate state mutation to entity's transitionTo method
        // The entity is managed inside the @Transactional boundary;
        // Hibernate dirty checking flushes changes at commit.
        StatusMetadata metadata = new StatusMetadata(actorId, actorUsername, actorRole, when);
        user.transitionTo(target, metadata);

        LocalDateTime whenLocal = LocalDateTime.ofInstant(when, ZoneOffset.UTC);
        historyRepository.save(new UserStatusHistory(user, previousStatus, target, reason, actor, whenLocal));
    }
}
