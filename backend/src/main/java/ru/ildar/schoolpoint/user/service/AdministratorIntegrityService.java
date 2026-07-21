package ru.ildar.schoolpoint.user.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.authorization.security.repository.RoleRepository;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.entity.UserStatus;
import ru.ildar.schoolpoint.user.exception.AdministratorMissingException;
import ru.ildar.schoolpoint.user.exception.CannotDeleteLastSystemAdminException;
import ru.ildar.schoolpoint.user.repository.UserRepository;

/**
 * Enforces the invariant that the system must always have at least one
 * non-deleted {@code SYSTEM_ADMIN} account.
 *
 * <p>SYSTEM_ADMIN is the platform operator role. Unlike ADMINISTRATOR (business/data
 * administrator), SYSTEM_ADMIN manages the SchoolPoint platform itself and must never
 * disappear from the system. This service prevents:
 * <ul>
 *   <li>Deletion of the last SYSTEM_ADMIN user via {@link #ensureSystemAdminCanBeDeleted}.</li>
 *   <li>Role downgrade of the last SYSTEM_ADMIN user via {@link #ensureSystemAdminRoleChangeAllowed}.</li>
 * </ul>
 *
 * <p>ADMINISTRATOR accounts are <b>not</b> protected by this service.
 *
 * <p><b>Counting semantics:</b> All non-deleted SYSTEM_ADMIN accounts participate
 * in the invariant. Only {@link UserStatus#DELETED} accounts are excluded.
 * BLOCKED, PENDING_EMAIL_VERIFICATION, ACTIVE, and any other non-deleted statuses
 * all count toward the invariant.
 *
 * <p>For administrative statistics (count of all admin accounts), see
 * {@link AdministrationStatisticsService}.
 *
 * <h2>Technical debt</h2>
 * <dl>
 *   <dt>SECURITY-021</dt>
 *   <dd>{@link ru.ildar.schoolpoint.user.exception.AdministratorMissingException} is thrown
 *       when downgrading the last SYSTEM_ADMIN. This is semantically a continuity violation,
 *       not an administrator lookup failure. A dedicated exception
 *       (e.g. {@code CannotDowngradeLastSystemAdminException}) should be introduced for clarity.</dd>
 *   <dt>SECURITY-022 — RESOLVED</dt>
 *   <dd>{@link ru.ildar.schoolpoint.user.exception.CannotDeleteLastSystemAdminException} was introduced
 *       to replace the generic CannotDeleteLastAdminException. The exception now accurately communicates
 *       that it protects the last SYSTEM_ADMIN. The legacy class has been removed.</dd>
 * </dl>
 */
@Service
public class AdministratorIntegrityService {

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;

    public AdministratorIntegrityService(UserRepository userRepository,
                                         RoleRepository roleRepository) {
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
    }

    /**
     * Returns {@code true} if at least one non-deleted SYSTEM_ADMIN exists.
     *
     * @see #countSystemAdmins()
     */
    @Transactional(readOnly = true)
    public boolean systemAdminExists() {
        return countSystemAdmins() > 0;
    }

    /**
     * Returns the number of non-deleted SYSTEM_ADMIN accounts.
     * ADMINISTRATOR accounts are ignored.
     *
     * @see AdministratorIntegrityService for counting semantics
     */
    @Transactional(readOnly = true)
    public long countSystemAdmins() {
        return userRepository.countByRoleCodeAndStatusNot(RoleCode.SYSTEM_ADMIN, UserStatus.DELETED);
    }

    /**
     * Ensures at least one non-deleted SYSTEM_ADMIN exists.
     *
     * @throws AdministratorMissingException if no non-deleted SYSTEM_ADMIN exists
     */
    @Transactional(readOnly = true)
    public void ensureSystemAdminExists() {
        if (!systemAdminExists()) {
            throw new AdministratorMissingException(
                "No SYSTEM_ADMIN exists in the system."
            );
        }
    }

    /**
     * Ensures the given user can be deleted without violating the SYSTEM_ADMIN
     * continuity invariant.
     *
     * <p>Only SYSTEM_ADMIN accounts are checked; other roles pass through.
     * The last non-deleted SYSTEM_ADMIN cannot be deleted.
     *
     * @param user the user being deleted
     * @throws CannotDeleteLastSystemAdminException if the user is the last SYSTEM_ADMIN
     */
    @Transactional(readOnly = true)
    public void ensureSystemAdminCanBeDeleted(UserEntity user) {
        if (user.getRole() == null) return;
        if (user.getRole().getCode() != RoleCode.SYSTEM_ADMIN) return;

        if (isLastSystemAdmin()) {
            throw new CannotDeleteLastSystemAdminException();
        }
    }

    /**
     * Ensures the role change does not violate the SYSTEM_ADMIN continuity invariant.
     *
     * <p>Only SYSTEM_ADMIN accounts are checked; other roles pass through.
     * The last non-deleted SYSTEM_ADMIN cannot be downgraded to any other role
     * (including ADMINISTRATOR).
     *
     * <p>TECH DEBT (SECURITY-021): Throws {@link AdministratorMissingException}
     * for continuity violations. A dedicated exception would better communicate intent.
     *
     * @param user the user whose role is changing
     * @param targetRoleCode the target role
     * @throws AdministratorMissingException if the user is the last SYSTEM_ADMIN and
     *         the target role is not SYSTEM_ADMIN
     */
    @Transactional(readOnly = true)
    public void ensureSystemAdminRoleChangeAllowed(UserEntity user, RoleCode targetRoleCode) {
        if (user.getRole() == null) return;

        RoleCode currentRole = user.getRole().getCode();
        if (currentRole != RoleCode.SYSTEM_ADMIN) return;
        if (targetRoleCode == RoleCode.SYSTEM_ADMIN) return;

        if (isLastSystemAdmin()) {
            throw new AdministratorMissingException(
                "Cannot downgrade the last SYSTEM_ADMIN. System must have at least one SYSTEM_ADMIN."
            );
        }
    }

    /**
     * Checks whether the given user can be restored without violating the
     * SYSTEM_ADMIN continuity invariant.
     *
     * <p>Currently a no-op for all roles. Future implementations may restrict
     * restoration of SYSTEM_ADMIN accounts (e.g. require at least one active
     * SYSTEM_ADMIN to approve the restoration).
     *
     * @param user the deleted user being restored
     */
    public void ensureSystemAdminCanBeRestored(UserEntity user) {
        // Future guard: SYSTEM_ADMIN restore invariants will be enforced here.
    }

    /**
     * Returns {@code true} if only one (or zero) non-deleted SYSTEM_ADMIN remains.
     *
     * <p>Used by {@link #ensureSystemAdminCanBeDeleted},
     * {@link #ensureSystemAdminRoleChangeAllowed} and
     * {@link #ensureSystemAdminCanBeRestored} to check the continuity invariant.
     *
     * <p>Acquires a pessimistic row lock on the SYSTEM_ADMIN role before checking
     * the count. This serialises concurrent SYSTEM_ADMIN invariant checks,
     * preventing a TOCTOU race where two requests could delete the last two
     * SYSTEM_ADMIN users simultaneously.
     */
    private boolean isLastSystemAdmin() {
        roleRepository.findByCodeForUpdate(RoleCode.SYSTEM_ADMIN);
        return userRepository.countByRoleCodeAndStatusNot(RoleCode.SYSTEM_ADMIN, UserStatus.DELETED) <= 1;
    }
}