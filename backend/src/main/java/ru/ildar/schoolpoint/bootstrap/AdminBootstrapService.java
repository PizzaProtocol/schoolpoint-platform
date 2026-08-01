package ru.ildar.schoolpoint.bootstrap;


import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.auth.service.PasswordService;
import ru.ildar.schoolpoint.preference.service.UserPreferenceService;
import ru.ildar.schoolpoint.user.entity.UserCreationPolicy;
import ru.ildar.schoolpoint.user.entity.UserCreationSpec;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.entity.UserFactory;
import ru.ildar.schoolpoint.user.entity.UserStatus;
import ru.ildar.schoolpoint.user.repository.UserRepository;
import ru.ildar.schoolpoint.authorization.security.entity.RoleEntity;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.authorization.security.repository.RoleRepository;
import ru.ildar.schoolpoint.audit.annotation.AuditExempt;

/**
 * Service layer for admin bootstrap synchronization.
 *
 * <p>This service handles the business logic for ensuring an admin user
 * exists in the system. It is invoked at startup by {@link BootstrapCoordinator}.
 *
 * <h2>SECURITY CONTRACT</h2>
 *
 * <p>Bootstrap may create the initial administrator, but must NEVER overwrite
 * an existing password.
 *
 * <p>Modification of an existing administrator password from this service is
 * considered a <b>SECURITY BUG</b>.
 *
 * <p>Password lifecycle is managed only by {@code PasswordWorkflowService}.
 *
 * <p>Contract rules:
 * <ul>
 *   <li>Bootstrap uses the configured password ONLY when creating a new
 *       administrator.</li>
 *   <li>For an existing administrator Bootstrap must NEVER modify:
 *       {@code passwordHash}, {@code mustChangePassword}, password history,
 *       password expiration, {@code tokenVersion}, or any security flag.</li>
 *   <li>Forbidden for existing admins: {@code PasswordService.changePasswordByUser},
 *       {@code PasswordService.adminResetPassword},
 *       {@code PasswordService.requirePasswordChange},
 *       {@code PasswordService.activatePassword},
 *       {@code PasswordService.markPasswordExpired},
 *       {@code PasswordWorkflowService},
 *       {@code UserEntity.updatePassword},
 *       {@code UserEntity.adminResetPassword},
 *       {@code UserEntity.requirePasswordChange}.</li>
 *   <li>The bootstrap password is resolved exclusively from configuration
 *       ({@code AdminProperties}), which is bound from the environment
 *       variable defined in {@code application-{profile}.yml}. This service
 *       never reads environment variables or knows concrete password values.</li>
 * </ul>
 *
 * <p>This contract is enforced by tests: {@code BootstrapSecurityArchitectureTest}
 * (ArchUnit rules — build fails on violation), {@code BootstrapPasswordContractTest}
 * (integration — restart immutability), {@code BootstrapCreatesAdminFromEnvironmentTest},
 * {@code BootstrapPasswordHardcodeTest} and {@code BootstrapPasswordSourceIsolationTest}.
 *
 * <h2>PropertySource precedence for {@code app.admin.password}</h2>
 *
 * <p>Spring Boot resolves {@code app.admin.password} from the following
 * PropertySources (highest priority first):
 * <ol>
 *   <li>Command-line arguments ({@code --app.admin.password=...})</li>
 *   <li>OS environment variables</li>
 *   <li>Profile-specific application files ({@code application-{profile}.yml})</li>
 *   <li>Imported config files ({@code spring.config.import})</li>
 *   <li>{@code application.yml} / {@code application.properties}</li>
 * </ol>
 *
 * <p>The value seen by {@link AdminProperties#password()} at runtime is the
 * resolved value from the <b>highest-priority PropertySource</b> that defines
 * the property. When a property is defined in multiple PropertySources, the
 * highest-priority source wins — there is no "placeholder resolution happens
 * before override" issue. If two PropertySources of the same precedence
 * define the same property, the one loaded later wins (typically the
 * profile-specific file overrides the imported config).
 *
 * <h2>Deployment semantics (SECURITY-CRITICAL)</h2>
 * <ul>
 *   <li><b>No admin exists:</b> Creates one from configuration with
 *       {@code mustChangePassword=true}. The config password is used exactly
 *       once here and is NEVER read again for this user.</li>
 *   <li><b>Admin exists:</b> Bootstrap is a <b>structural no-op</b> on user
 *       data. It does NOT touch password, email, displayName,
 *       mustChangePassword, tokenVersion, passwordChangedAt, or
 *       bootstrapAccount. The only structural recovery performed is
 *       re-asserting the ADMIN role if it has been unassigned.</li>
 * </ul>
 *
 * <p><b>Security implications:</b>
 * <ul>
 *   <li>Passwords are never logged — only diagnostic metadata</li>
 *   <li>Password complexity validation enforced in production (unless
 *       explicitly disabled)</li>
 *   <li>{@code mustChangePassword=true} forces password change on first
 *       login (initial creation only)</li>
 *   <li>User-chosen passwords are NEVER overwritten on subsequent startups</li>
 * </ul>
 */
@Slf4j
@Service
@RequiredArgsConstructor
@ConditionalOnProperty(name = "app.admin.enabled", havingValue = "true", matchIfMissing = true)
@AuditExempt(reason = "Bootstrap — startup-only, single-use operation")
public class AdminBootstrapService {

    private final UserRepository userRepository;
    private final PasswordService passwordService;
    private final AdminProperties adminProperties;
    private final UserFactory userFactory;
    private final RoleRepository roleRepository;
    private final UserPreferenceService userPreferenceService;
    private final RolePermissionAssignmentService rolePermissionAssignmentService;
    private final Environment environment;


    // ────────────────────────────────────────────────────────────────i
    // Public API
    // ────────────────────────────────────────────────────────────────

    /**
     * Executes the admin bootstrap synchronization process.
     * Logs a structured outcome line on completion.
     */
    @Transactional
    public AdminSynchronizationResult synchronize() {
        String activeProfile = resolveActiveProfile();
        String passwordSource = resolvePasswordSource(activeProfile);
        String encoderName = resolveEncoderName();
        String login = adminProperties.username();
        String password = adminProperties.password();

        validatePreBootstrap(password, activeProfile);

        long activeSystemAdmins = userRepository.countByRoleCodeAndStatusNot(
                RoleCode.SYSTEM_ADMIN, UserStatus.DELETED);

        AdminSynchronizationResult result;
        if (activeSystemAdmins > 1) {
            result = handleMultipleAdmins(activeSystemAdmins);
        } else if (activeSystemAdmins == 1) {
            // syncOnStartup controls whether boot inspects an existing admin.
            // Either way, existing admin user data is NEVER modified:
            // password, mustChangePassword, email, displayName — nothing is
            // touched. The only structural action allowed is role recovery.
            if (!adminProperties.syncOnStartup()) {
                log.info("ADMIN_BOOTSTRAP_SKIP: sync-on-startup disabled. Admin data preserved.");
                result = new AdminSynchronizationResult(
                        AdminSynchronizationStatus.SKIPPED,
                        AdminSynchronizationCode.ADMIN_SYNC_SKIPPED,
                        "syncOnStartup=false — existing admin preserved.");
            } else {
                result = handleExistingAdmin(configUsername());
            }
        } else {
            result = createAdmin(password, activeProfile);
        }

        logBootstrapOutcome(result, login, activeProfile, passwordSource,
                resolveMustChangePasswordForLogin(login), encoderName);
        return result;
    }

    // ────────────────────────────────────────────────────────────────
    // Handler methods
    // ────────────────────────────────────────────────────────────────

    private AdminSynchronizationResult handleMultipleAdmins(long count) {
        log.warn("ADMIN_BOOTSTRAP_ERROR: Multiple SYSTEM_ADMIN accounts (count={}). Aborted.", count);
        throw new IllegalStateException(
                "Multiple SYSTEM_ADMIN accounts detected (" + count + "). "
                        + "Exactly one SYSTEM_ADMIN is allowed. Bootstrap aborted.");
    }

    private AdminSynchronizationResult handleExistingAdmin(String username) {
        java.util.Optional<UserEntity> optAdmin = userRepository.findNonDeletedByUsername(username);
        if (optAdmin == null || optAdmin.isEmpty()) {
            log.warn("ADMIN_BOOTSTRAP_SKIP: SYSTEM_ADMIN exists with different username (config={}). Skipped.",
                    username);
            return new AdminSynchronizationResult(
                    AdminSynchronizationStatus.SKIPPED,
                    AdminSynchronizationCode.ADMIN_SYNC_SKIPPED,
                    "Active SYSTEM_ADMIN exists with different username. Skipped.");
        }
        return updateExistingAdmin(optAdmin.get());
    }

    /**
     * Synchronizes an existing administrator with current configuration.
     *
     * <p>SECURITY CONTRACT: Bootstrap is a <b>structural no-op</b> on user
     * data regardless of profile — it does NOT overwrite passwordHash,
     * mustChangePassword, email, displayName, tokenVersion,
     * passwordChangedAt, or bootstrapAccount. The only operation allowed is
     * re-asserting the SYSTEM_ADMIN role if it has been unassigned.
     */
    @Transactional
    protected AdminSynchronizationResult updateExistingAdmin(UserEntity admin) {
        return updateExistingAdminNonLocal(admin);
    }

    /**
     * Non-local profile: structural no-op on user data.
     * Only role recovery is performed — never credential state.
     */
    private AdminSynchronizationResult updateExistingAdminNonLocal(UserEntity admin) {
        boolean roleRecovered = recoverAdminRoleIfMissing(admin);

        if (roleRecovered) {
            userRepository.save(admin);
            log.info("ADMIN_BOOTSTRAP_SYNC: Updated. username={}, roleRecovered={}",
                    admin.getUsername(), roleRecovered);
            return new AdminSynchronizationResult(
                    AdminSynchronizationStatus.UPDATED,
                    AdminSynchronizationCode.ADMIN_UPDATED,
                    "Admin updated — roleRecovered=" + roleRecovered);
        }

        return new AdminSynchronizationResult(
                AdminSynchronizationStatus.SKIPPED,
                AdminSynchronizationCode.ADMIN_SYNC_SKIPPED,
                "Administrator already exists. All user data preserved.");
    }

    /**
     * Creates a new admin user from configuration.
     *
     * <p>Uses the aggregate-root persistence pattern:
     * <ol>
     *   <li>Build the {@link UserEntity} aggregate via {@link UserFactory}</li>
     *   <li>Mutate through domain methods ({@code requirePasswordChange},
     *       {@code setRole})</li>
     *   <li>Persist via {@link UserRepository}</li>
     * </ol>
     */
    @Transactional
    protected AdminSynchronizationResult createAdmin(String password, String activeProfile) {
        String username = adminProperties.username();
        String email = adminProperties.email();
        String displayName = adminProperties.displayName();

        if (adminProperties.strictPasswordPolicy()) {
            passwordService.validateAdminPassword(password);
        }

        assertIdentifiersAvailable(username, email);

        String encodedPassword = passwordService.createPasswordHash(password);

        UserCreationSpec spec = new UserCreationSpec(
                username, email, encodedPassword, displayName, null, null);
        UserEntity admin = userFactory.create(spec, UserCreationPolicy.bootstrapAdmin());

        roleRepository.findByCode(RoleCode.SYSTEM_ADMIN)
                .ifPresentOrElse(admin::setRole, () -> {
                    throw new IllegalStateException(
                            "SYSTEM_ADMIN role missing from `roles` table. "
                                    + "Flyway migration V108 must have run before bootstrap.");
                });

        userRepository.save(admin);

        userPreferenceService.createDefaultPreferences(admin);
        rolePermissionAssignmentService.assignAllPermissions(admin.getRole());

        log.info("ADMIN_BOOTSTRAP_CREATE: Admin created. username={}, email={}", username, email);

        return new AdminSynchronizationResult(
                AdminSynchronizationStatus.CREATED,
                AdminSynchronizationCode.ADMIN_CREATED,
                "Admin user created successfully");
    }

    // ────────────────────────────────────────────────────────────────
    // Pre-bootstrap validation
    // ────────────────────────────────────────────────────────────────

    /**
     * Fail-fast check that the configured username/email are not already
     * taken. Soft-deleted accounts permanently reserve their identifiers,
     * so those collisions are detected too.
     */
    private void assertIdentifiersAvailable(String username, String email) {
        if (userRepository.existsByUsernameIgnoreCase(username)) {
            boolean reservedByDeleted = userRepository.findNonDeletedByUsername(username).isEmpty();
            throw new IllegalStateException(
                    "ADMIN_BOOTSTRAP_CONFIG_ERROR: Username '" + username + "' is already used"
                            + (reservedByDeleted
                            ? " — deleted accounts permanently reserve identifiers."
                            : "") + " Choose a different app.admin.username.");
        }
        if (userRepository.existsByEmailIgnoreCase(email)) {
            boolean reservedByDeleted = userRepository.findNonDeletedByEmail(email).isEmpty();
            throw new IllegalStateException(
                    "ADMIN_BOOTSTRAP_CONFIG_ERROR: Email '" + email + "' is already used"
                            + (reservedByDeleted
                            ? " — deleted accounts permanently reserve identifiers."
                            : "") + " Choose a different app.admin.email.");
        }
    }

    /**
     * Validates configuration BEFORE any bootstrap action.
     *
     * <p>The bootstrap password is resolved exclusively from configuration
     * (application-{profile}.yml binds it from the environment variable
     * defined there). A null/blank password means the operator failed to
     * provide one for the active profile.
     */
    private void validatePreBootstrap(String password, String activeProfile) {
        if (password == null || password.isBlank()) {
            throw new IllegalStateException(
                    "ADMIN_BOOTSTRAP_CONFIG_ERROR: admin password is null or blank. "
                            + "For profile '" + activeProfile + "', set app.admin.password "
                            + "in the corresponding application-{profile}.yml file "
                            + "or via the environment variable referenced there.");
        }
    }

    // ────────────────────────────────────────────────────────────────
    // Role recovery
    // ────────────────────────────────────────────────────────────────

    private boolean recoverAdminRoleIfMissing(UserEntity admin) {
        if (admin.getRole() == null || !RoleCode.SYSTEM_ADMIN.name()
                .equals(admin.getRole().getCode().name())) {
            roleRepository.findByCode(RoleCode.SYSTEM_ADMIN)
                    .ifPresentOrElse(admin::setRole, () -> {
                        throw new IllegalStateException(
                                "SYSTEM_ADMIN role missing from `roles` table. "
                                        + "Flyway migration must have run before bootstrap.");
                    });
            return true;
        }
        return false;
    }

    // ────────────────────────────────────────────────────────────────
    // Diagnostic helpers
    // ────────────────────────────────────────────────────────────────

    private String resolveActiveProfile() {
        String[] activeProfiles = environment.getActiveProfiles();
        return activeProfiles.length > 0 ? activeProfiles[0] : "";
    }

    private String resolvePasswordSource(String activeProfile) {
        return "application-" + activeProfile + ".yml:app.admin.password";
    }

    private String resolveEncoderName() {
        return "PasswordEncoderFacade(BCrypt)";
    }

    private String configUsername() {
        return adminProperties.username();
    }

    private Boolean resolveMustChangePasswordForLogin(String username) {
        try {
            return userRepository.findNonDeletedByUsername(username)
                    .map(UserEntity::isMustChangePassword)
                    .orElse(null);
        } catch (Exception e) {
            return null;
        }
    }

    /**
     * Single structured log line for the bootstrap outcome.
     * No password-derived information is logged.
     */
    private void logBootstrapOutcome(
            AdminSynchronizationResult result,
            String login,
            String activeProfile,
            String passwordSource,
            Boolean mustChangePassword,
            String encoder) {
        var mode = switch (result.status()) {
            case CREATED -> "CREATE";
            case UPDATED -> "UPDATE";
            case SKIPPED -> "SKIP";
        };
        log.info("ADMIN_BOOTSTRAP mode={} login={} profile={} source={}"
                        + " mustChangePassword={} encoder={} code={}",
                mode, login, activeProfile, passwordSource,
                mustChangePassword, encoder, result.code());
    }
}
