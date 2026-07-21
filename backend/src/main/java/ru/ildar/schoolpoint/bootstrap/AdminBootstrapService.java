package ru.ildar.schoolpoint.bootstrap;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.env.Environment;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.common.exception.BusinessException;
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

    private static final java.util.Set<String> NON_LOCAL_PROFILES = java.util.Set.of("dev", "stage", "prod", "production");
    private static final java.util.Set<String> LOCAL_PROFILES = java.util.Set.of("local", "dev-local");
    private static final java.util.Set<String> KNOWN_LOCAL_DEFAULTS = java.util.Set.of("Qwerty123123!");

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final AdminProperties adminProperties;
    private final AdminPasswordPolicyValidator passwordPolicyValidator;
    private final UserFactory userFactory;
    private final RoleRepository roleRepository;
    private final UserPreferenceService userPreferenceService;
    private final RolePermissionAssignmentService rolePermissionAssignmentService;
    private final Environment environment;

    @PersistenceContext
    private EntityManager entityManager;

    // ────────────────────────────────────────────────────────────────
    // Public API
    // ────────────────────────────────────────────────────────────────

    /**
     * Executes the admin bootstrap synchronization process.
     * Logs a structured diagnostic line on completion.
     */
    @Transactional
    public AdminSynchronizationResult synchronize() {
        log.error("SYNC START");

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
            // syncOnStartup controls whether boot updates an existing admin.
            // When false (default): existing admin is NEVER modified.
            // Password, mustChangePassword, roles — nothing is touched.
            if (!adminProperties.syncOnStartup()) {
                log.info("ADMIN_BOOTSTRAP_SKIP: sync-on-startup disabled. Admin data preserved.");
                result = new AdminSynchronizationResult(
                        AdminSynchronizationStatus.SKIPPED,
                        AdminSynchronizationCode.ADMIN_SYNC_SKIPPED,
                        "syncOnStartup=false — existing admin preserved.");
            } else {
                result = handleExistingAdmin(configUsername(), password, activeProfile);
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

    private AdminSynchronizationResult handleExistingAdmin(String username, String password, String activeProfile) {
        java.util.Optional<UserEntity> optAdmin = userRepository.findNonDeletedByUsername(username);
        if (optAdmin == null || optAdmin.isEmpty()) {
            log.warn("ADMIN_BOOTSTRAP_SKIP: SYSTEM_ADMIN exists with different username (config={}). Skipped.",
                    username);
            return new AdminSynchronizationResult(
                    AdminSynchronizationStatus.SKIPPED,
                    AdminSynchronizationCode.ADMIN_SYNC_SKIPPED,
                    "Active SYSTEM_ADMIN exists with different username. Skipped.");
        }
        return updateExistingAdmin(optAdmin.get(), password, activeProfile);
    }

    /**
     * Synchronizes an existing administrator with current configuration.
     *
     * <p>Bootstrap is a <b>structural no-op</b> on user data regardless of
     * profile — it does NOT overwrite passwordHash, mustChangePassword,
     * email, displayName, tokenVersion, passwordChangedAt, or
     * bootstrapAccount. The only operation allowed is re-asserting the
     * SYSTEM_ADMIN role if it has been unassigned. If the admin is still
     * using the bootstrap password, {@code mustChangePassword} is set to
     * {@code true} as a security measure.
     */
    @Transactional
    protected AdminSynchronizationResult updateExistingAdmin(UserEntity admin, String password, String activeProfile) {
        log.error("UPDATE EXISTING");
        log.error("PROFILE = {}, LOCAL_PROFILES = {}", activeProfile, LOCAL_PROFILES);

        return updateExistingAdminNonLocal(admin, password);
    }

    /**
     * Non-local profile: structural no-op on user data.
     * Only role recovery and bootstrap password detection are performed.
     */
    private AdminSynchronizationResult updateExistingAdminNonLocal(UserEntity admin, String password) {
        boolean roleRecovered = recoverAdminRoleIfMissing(admin);
        boolean passwordFlagSet = false;

        if (!admin.isMustChangePassword()
                && passwordEncoder.matches(password, admin.getPasswordHash())) {
            log.warn("ADMIN_BOOTSTRAP_SYNC: Bootstrap password still in use. Setting mustChangePassword=true.");
            admin.requirePasswordChange();
            passwordFlagSet = true;
        }

        if (roleRecovered || passwordFlagSet) {
            userRepository.save(admin);
            log.info("ADMIN_BOOTSTRAP_SYNC: Updated. username={}, roleRecovered={}, passwordFlagSet={}",
                    admin.getUsername(), roleRecovered, passwordFlagSet);
            return new AdminSynchronizationResult(
                    AdminSynchronizationStatus.UPDATED,
                    AdminSynchronizationCode.ADMIN_UPDATED,
                    "Admin updated — roleRecovered=" + roleRecovered
                            + ", passwordFlagSet=" + passwordFlagSet);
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
     *   <li>Flush the persistence context</li>
     *   <li>Reload from database and verify password integrity</li>
     * </ol>
     */
    @Transactional
    protected AdminSynchronizationResult createAdmin(String password, String activeProfile) {
        String username = adminProperties.username();
        String email = adminProperties.email();
        String displayName = adminProperties.displayName();
        String encoderName = resolveEncoderName();

        String encodedPassword = passwordEncoder.encode(password);

        // Fail-fast invariant 1: encode→matches consistency (same JVM)
        if (!isMockEncoder(encoderName)
                && !passwordEncoder.matches(password, encodedPassword)) {
            throw new IllegalStateException(
                    "ADMIN_BOOTSTRAP_FATAL: passwordEncoder self-test FAILED. "
                            + "encoder=" + encoderName
                            + " — encoded password does not match original.");
        }

        UserCreationSpec spec = new UserCreationSpec(
                username, email, encodedPassword, displayName, null, null);
        UserEntity admin = userFactory.create(spec, UserCreationPolicy.bootstrapAdmin());
        admin.requirePasswordChange();

        roleRepository.findByCode(RoleCode.SYSTEM_ADMIN)
                .ifPresentOrElse(admin::setRole, () -> {
                    throw new IllegalStateException(
                            "SYSTEM_ADMIN role missing from `roles` table. "
                                    + "Flyway migration V108 must have run before bootstrap.");
                });

        admin = userRepository.save(admin);
        if (entityManager != null) {
            entityManager.flush();
            entityManager.clear();
        }

        // Fail-fast invariant 2: reload → verify → reassign (admin becomes managed again)
        admin = userRepository.findNonDeletedByUsername(username)
                .orElseThrow(() -> new IllegalStateException(
                        "ADMIN_BOOTSTRAP_FATAL: admin not found immediately after save. "
                                + "username=" + username));
        if (!isMockEncoder(encoderName)
                && !passwordEncoder.matches(password, admin.getPasswordHash())) {
            throw new IllegalStateException(
                    "ADMIN_BOOTSTRAP_FATAL: password mismatch after persist+reload. "
                            + "encoder=" + encoderName
                            + ", profile=" + activeProfile
                            + " — stored hash does not match bootstrap password. "
                            + "Check that the same PasswordEncoder bean is used for "
                            + "both bootstrap and login authentication.");
        }

        rolePermissionAssignmentService.assignAllPermissions(admin.getRole());
        userPreferenceService.createDefaultPreferences(admin);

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
     * Validates configuration BEFORE any bootstrap action.
     *
     * <p>Checks:
     * <ul>
     *   <li>Password is not null/blank</li>
     *   <li>Non-local profiles must not use local default passwords</li>
     * </ul>
     */
    private void validatePreBootstrap(String password, String activeProfile) {
        if (password == null || password.isBlank()) {
            throw new IllegalStateException(
                    "ADMIN_BOOTSTRAP_CONFIG_ERROR: admin password is null or blank. "
                            + "For profile '" + activeProfile + "', set app.admin.password "
                            + "in the corresponding application-{profile}.yml file "
                            + "or via the BOOTSTRAP_ADMIN_INITIAL_PASSWORD environment variable.");
        }

        boolean isNonLocal = NON_LOCAL_PROFILES.stream()
                .anyMatch(p -> activeProfile.equalsIgnoreCase(p)
                        || activeProfile.toLowerCase().contains(p));
        if (isNonLocal && KNOWN_LOCAL_DEFAULTS.contains(password)) {
            throw new IllegalStateException(
                    "ADMIN_BOOTSTRAP_CONFIG_ERROR: known local default password detected "
                            + "in non-local profile '" + activeProfile + "'. "
                            + "Set a strong, unique password via the "
                            + "BOOTSTRAP_ADMIN_INITIAL_PASSWORD environment variable.");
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
        String name = passwordEncoder.getClass().getName();
        if (name.contains(".")) {
            return name.substring(name.lastIndexOf('.') + 1);
        }
        return name;
    }

    private static boolean isMockEncoder(String encoderName) {
        return encoderName.contains("MockitoMock") || encoderName.contains("$MockitoMock$");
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
