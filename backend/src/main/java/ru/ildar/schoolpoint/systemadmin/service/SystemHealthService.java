package ru.ildar.schoolpoint.systemadmin.service;

import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.systemadmin.dto.SystemHealthResponse;
import ru.ildar.schoolpoint.systemadmin.model.SystemHealthStatus;
import ru.ildar.schoolpoint.user.entity.UserStatus;
import ru.ildar.schoolpoint.user.repository.UserRepository;

/**
 * Evaluates SYSTEM_ADMIN availability in the platform.
 *
 * <p><b>Operational health semantics:</b> This service counts only
 * <em>active</em> ({@link UserStatus#ACTIVE}) SYSTEM_ADMIN accounts.
 * BLOCKED and PENDING_EMAIL_VERIFICATION accounts are excluded because
 * they cannot actively operate the platform. This differs from the
 * SYSTEM_ADMIN continuity invariant (see
 * {@link ru.ildar.schoolpoint.user.service.AdministratorIntegrityService}),
 * which counts all non-deleted SYSTEM_ADMIN accounts regardless of status.
 *
 * <p><b>Status mapping:</b>
 * <ul>
 *   <li>{@code 0} active SYSTEM_ADMINs → {@link SystemHealthStatus#CRITICAL}</li>
 *   <li>{@code 1} active SYSTEM_ADMIN  → {@link SystemHealthStatus#WARNING}</li>
 *   <li>{@code 2+} active SYSTEM_ADMINs → {@link SystemHealthStatus#HEALTHY}</li>
 * </ul>
 *
 * <p><b>Callers:</b>
 * <ul>
 *   <li>{@link ru.ildar.schoolpoint.systemadmin.component.SystemAdminHealthStartupCheck} — evaluates health at application startup</li>
 *   <li>{@link ru.ildar.schoolpoint.systemadmin.service.RecoveryModeService} — checks whether the platform has entered recovery mode</li>
 *   <li>{@link ru.ildar.schoolpoint.systemadmin.controller.SystemHealthController} — exposes health via REST API</li>
 * </ul>
 */
@Service
public class SystemHealthService {

    private final UserRepository userRepository;

    public SystemHealthService(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    /**
     * Returns a full health response DTO including status and the raw count
     * of active SYSTEM_ADMIN accounts.
     *
     * <p>The returned switch expression is exhaustive: adding a new constant
     * to {@link SystemHealthStatus} will cause a compile-time error, ensuring
     * that this method is updated.
     */
    public SystemHealthResponse getHealth() {
        long activeAdmins = countActiveSystemAdmins();
        return switch (evaluate(activeAdmins)) {
            case CRITICAL -> SystemHealthResponse.critical();
            case WARNING -> SystemHealthResponse.warning(activeAdmins);
            case HEALTHY -> SystemHealthResponse.healthy(activeAdmins);
        };
    }

    /**
     * Returns the current operational health status of the SYSTEM_ADMIN pool.
     *
     * <p>Canonical method for obtaining {@link SystemHealthStatus}.
     * Used by startup checks, recovery mode detection, and REST endpoints.
     */
    public SystemHealthStatus getStatus() {
        long activeAdmins = countActiveSystemAdmins();
        return evaluate(activeAdmins);
    }

    /**
     * Counts SYSTEM_ADMIN users whose account status is {@link UserStatus#ACTIVE}.
     *
     * <p>BLOCKED and PENDING_EMAIL_VERIFICATION accounts are excluded because
     * they cannot log in and perform platform operations.
     *
     * @return number of actively-operational SYSTEM_ADMIN accounts
     */
    private long countActiveSystemAdmins() {
        return userRepository.countByRoleCodeAndStatus(RoleCode.SYSTEM_ADMIN, UserStatus.ACTIVE);
    }

    /**
     * Maps a raw count of active SYSTEM_ADMIN accounts to a health status.
     *
     * @param activeAdmins the number of active SYSTEM_ADMIN accounts
     * @return {@link SystemHealthStatus#CRITICAL} if 0,
     *         {@link SystemHealthStatus#WARNING} if 1,
     *         {@link SystemHealthStatus#HEALTHY} if 2 or more
     */
    private static SystemHealthStatus evaluate(long activeAdmins) {
        if (activeAdmins == 0) return SystemHealthStatus.CRITICAL;
        if (activeAdmins == 1) return SystemHealthStatus.WARNING;
        return SystemHealthStatus.HEALTHY;
    }
}