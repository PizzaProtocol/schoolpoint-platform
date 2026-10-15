package ru.ildar.schoolpoint.bootstrap;

import jakarta.annotation.PostConstruct;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.DefaultApplicationArguments;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Import;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.TestPropertySource;
import ru.ildar.schoolpoint.auth.service.PasswordService;
import ru.ildar.schoolpoint.authorization.security.entity.PermissionEntity;
import ru.ildar.schoolpoint.authorization.security.entity.RoleEntity;
import ru.ildar.schoolpoint.authorization.security.model.PermissionCategory;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.authorization.security.repository.PermissionRepository;
import ru.ildar.schoolpoint.authorization.security.repository.RolePermissionRepository;
import ru.ildar.schoolpoint.authorization.security.repository.RoleRepository;
import ru.ildar.schoolpoint.user.entity.*;
import ru.ildar.schoolpoint.user.repository.UserRepository;
import ru.ildar.schoolpoint.support.BaseIntegrationTest;

import java.util.List;

import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Integration tests for Admin Bootstrap Synchronization.
 */
@TestPropertySource(properties = {
        "app.admin.username=testadmin",
        "app.admin.email=testadmin@schoolpoint.local",
        "app.admin.password=TestPassword123!",
        "app.admin.display-name=Test Administrator",
        // sync-on-startup MUST be true so AdminBootstrapService bean is created
        // (the service is @ConditionalOnProperty on this flag). With the new
        // security semantics (bootstrap never overwrites user data on existing
        // admins) sync-on-startup is mostly a structural-recovery trigger;
        // the value of this flag no longer changes whether user data is
        // overwritten — it never is.
        "app.admin.sync-on-startup=true",
        "app.admin.allow-insecure-passwords=false",
        "app.admin.enabled=true",
        // Strict policy MUST be true here (overrides application-test.properties):
        // AdminPasswordPolicy reads strictness from the Environment, while
        // AdminBootstrapService gates on the AdminProperties record — both must
        // agree (as in production) for the weak-password rejection tests below.
        // @TestPropertySource wins over application-test.properties and applies
        // only to this class's ApplicationContext.
        "app.admin.strict-password-policy=true"
})
@Import(AdminBootstrapIntegrationTest.RolesTestConfig.class)
public class AdminBootstrapIntegrationTest extends BaseIntegrationTest {

    @TestConfiguration
    static class RolesTestConfig {
        @Autowired
        private RoleRepository roleRepository;

        @Autowired
        private PermissionRepository permissionRepository;

        @PostConstruct
        void seedRoles() {
            if (roleRepository.findByCode(RoleCode.SYSTEM_ADMIN).isEmpty()) {
                roleRepository.save(RoleEntity.builder()
                        .code(RoleCode.SYSTEM_ADMIN)
                        .nameKey("role.system_admin.name")
                        .descriptionKey("role.system_admin.description")
                        .priority(1)
                        .build());
            }
            if (permissionRepository.findByCode("ADMIN_INTEGRATION_TEST_PERM").isEmpty()) {
                permissionRepository.save(PermissionEntity.builder()
                        .code("ADMIN_INTEGRATION_TEST_PERM")
                        .name("Admin Integration Test Permission")
                        .shortDescription("Seed permission for admin bootstrap coordinator test")
                        .longDescription("Seed permission for admin bootstrap coordinator test")
                        .category(PermissionCategory.WORKSPACE)
                        .domain(ru.ildar.schoolpoint.authorization.security.model.PermissionDomain.WORKSPACE)
                        .active(true)
                        .assignable(true)
                        .build());
            }
        }
    }

    @Autowired
    private AdminBootstrapService adminBootstrapService;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private BootstrapCoordinator bootstrapCoordinator;

    @Autowired
    private UserFactory userFactory;

    @Autowired
    private UserLifecycleService userLifecycleService;

    @Autowired
    private PasswordService passwordService;

    @Autowired
    private ru.ildar.schoolpoint.preference.service.UserPreferenceService userPreferenceService;

    @Autowired
    private RoleRepository roleRepository;

    @Autowired
    private RolePermissionRepository rolePermissionRepository;

    @Autowired
    private PermissionRepository permissionRepository;

    @Autowired
    private RolePermissionAssignmentService rolePermissionAssignmentService;

    @Autowired
    private org.springframework.core.env.Environment environment;

    @jakarta.persistence.PersistenceContext
    private jakarta.persistence.EntityManager entityManager;

    @BeforeEach
    @org.springframework.transaction.annotation.Transactional
    void cleanDatabase() {
        entityManager.createNativeQuery("DELETE FROM user_status_history").executeUpdate();
        entityManager.createNativeQuery("DELETE FROM password_history").executeUpdate();
        entityManager.createNativeQuery("DELETE FROM user_preferences").executeUpdate();
        entityManager.createNativeQuery("DELETE FROM users").executeUpdate();
    }

    @AfterEach
    @org.springframework.transaction.annotation.Transactional
    void cleanup() {
        entityManager.createNativeQuery("DELETE FROM user_status_history").executeUpdate();
        entityManager.createNativeQuery("DELETE FROM password_history").executeUpdate();
        entityManager.createNativeQuery("DELETE FROM user_preferences").executeUpdate();
        entityManager.createNativeQuery("DELETE FROM users").executeUpdate();
    }

    @Test
    void bootstrap_createsAdmin_whenNoAdminExists() {
        // Act
        AdminSynchronizationResult result = adminBootstrapService.synchronize();

        // Assert
        assertThat(result.status()).isEqualTo(AdminSynchronizationStatus.CREATED);
        assertThat(result.code()).isEqualTo(AdminSynchronizationCode.ADMIN_CREATED);

        UserEntity admin = userRepository.findNonDeletedByUsername("testadmin").orElseThrow();
        assertThat(admin.getEmail()).isEqualTo("testadmin@schoolpoint.local");
        assertThat(admin.getDisplayName()).isEqualTo("Test Administrator");
        assertThat(admin.getRole()).isNotNull();
        assertThat(admin.getStatus()).isEqualTo(UserStatus.ACTIVE);
        assertThat(passwordEncoder.matches("TestPassword123!", admin.getPasswordHash())).isTrue();

        assertAllActivePermissionsAssigned();
    }

    @Test
    void bootstrap_createsAdmin_withMustChangePasswordTrue() {
        // Act
        AdminSynchronizationResult result = adminBootstrapService.synchronize();

        // Assert
        assertThat(result.status()).isEqualTo(AdminSynchronizationStatus.CREATED);

        UserEntity admin = userRepository.findNonDeletedByUsername("testadmin").orElseThrow();
        assertThat(admin.isMustChangePassword()).isTrue();
        assertThat(admin.isBootstrapAccount()).isTrue();
    }

    @Test
    void bootstrap_skips_whenAdminExistsAndSyncDisabled() {
        // Arrange
        UserEntity existingAdmin = createTestAdmin("testadmin", "testadmin@schoolpoint.local");
        userRepository.save(existingAdmin);

        // Act
        AdminSynchronizationResult result = adminBootstrapService.synchronize();

        // Assert
        assertThat(result.status()).isEqualTo(AdminSynchronizationStatus.SKIPPED);
        assertThat(result.code()).isEqualTo(AdminSynchronizationCode.ADMIN_SYNC_SKIPPED);

        UserEntity admin = userRepository.findNonDeletedByUsername("testadmin").orElseThrow();
        assertThat(admin.getEmail()).isEqualTo("testadmin@schoolpoint.local");
    }

    @Test
    void bootstrap_doesNotRevertUserData_whenAdminExists() {
        // SECURITY REGRESSION: bootstrap must NEVER overwrite user data
        // (password, email, displayName) on an existing administrator.
        // The previous implementation updated all three from configuration
        // on every startup, silently revoking the user's chosen password
        // and forcing the config values back on them. See the related tests
        // bootstrap_preservesUserChangedPassword_*, bootstrap_preservesUserChangedEmail_*,
        // bootstrap_preservesUserChangedDisplayName_* for the specific field cases.

        // Arrange: create an admin with values that differ from configuration
        UserEntity existingAdmin = createTestAdmin("testadmin", "oldemail@schoolpoint.local");
        existingAdmin.updatePersonalInfo("Operator-chosen display name", null, null, null, null, null);
        String userPassword = "UserChosenPassword#2026";
        existingAdmin.updatePassword(passwordEncoder.encode(userPassword), java.time.Instant.now());
        String originalHash = existingAdmin.getPasswordHash();
        Long originalTokenVersion = existingAdmin.getTokenVersion();
        userRepository.saveAndFlush(existingAdmin);

        // Override configuration with completely different values
        AdminProperties newConfigProps = new AdminProperties(
                "testadmin",
                "newemail@schoolpoint.local",
                "NewConfigPassword!",
                "Config Display Name",
                true,   // sync-on-startup=true should NOT enable data overwrite
                false,
                true
        );

        AdminBootstrapService syncService = createService(newConfigProps);

        // Act
        AdminSynchronizationResult result = syncService.synchronize();

        // Assert: result is SKIPPED because no structural recovery was needed
        assertThat(result.status()).isEqualTo(AdminSynchronizationStatus.SKIPPED);
        assertThat(result.code()).isEqualTo(AdminSynchronizationCode.ADMIN_SYNC_SKIPPED);

        // Assert: NO user data was overwritten
        UserEntity admin = userRepository.findNonDeletedByUsername("testadmin").orElseThrow();
        assertThat(admin.getEmail())
                .as("Email must be preserved (user data) — not reverted to config")
                .isEqualTo("oldemail@schoolpoint.local");
        assertThat(admin.getDisplayName())
                .as("DisplayName must be preserved (user data) — not reverted to config")
                .isEqualTo("Operator-chosen display name");
        assertThat(admin.getPasswordHash())
                .as("Password hash must be preserved exactly — not re-encoded from config")
                .isEqualTo(originalHash);
        assertThat(passwordEncoder.matches(userPassword, admin.getPasswordHash()))
                .as("User-chosen password must still authenticate")
                .isTrue();
        assertThat(passwordEncoder.matches("NewConfigPassword!", admin.getPasswordHash()))
                .as("Config password must NOT work after restart")
                .isFalse();
        assertThat(admin.getTokenVersion())
                .as("tokenVersion must not be bumped by bootstrap — would invalidate user sessions")
                .isEqualTo(originalTokenVersion);
        assertThat(admin.isMustChangePassword())
                .as("mustChangePassword must be preserved")
                .isFalse();
    }

    @Test
    void bootstrap_throws_whenMultipleAdminsExist() {
        // Arrange
        UserEntity admin1 = createTestAdmin("admin1", "admin1@schoolpoint.local");
        UserEntity admin2 = createTestAdmin("admin2", "admin2@schoolpoint.local");
        userRepository.save(admin1);
        userRepository.save(admin2);

        // Act & Assert
        assertThatThrownBy(() -> adminBootstrapService.synchronize())
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("Multiple SYSTEM_ADMIN accounts detected");
    }

    @Test
    void bootstrap_throws_whenEmailConflictDuringCreation() {
        // Arrange: pre-existing user with email matching the admin's config email.
        // UserCreationSpec constructor is (username, email, passwordHash, ...).
        UserCreationSpec conflictSpec = new UserCreationSpec(
                "regularuser",
                "testadmin@schoolpoint.local",
                passwordEncoder.encode("password"),
                "Regular User",
                null,
                null
        );
        UserCreationPolicy conflictPolicy = UserCreationPolicy.activeUser();
        UserEntity existingUser = userFactory.create(conflictSpec, conflictPolicy);
        userRepository.save(existingUser);

        // Act & Assert
        assertThatThrownBy(() -> adminBootstrapService.synchronize())
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("Email 'testadmin@schoolpoint.local' is already used");
    }

    @Test
    void bootstrap_throws_whenUsernameConflictDuringCreation() {
        // Arrange: pre-existing user with username matching the admin's config username.
        // UserCreationSpec constructor is (username, email, passwordHash, ...).
        UserCreationSpec conflictSpec = new UserCreationSpec(
                "testadmin",
                "regularuser@schoolpoint.local",
                passwordEncoder.encode("password"),
                "Regular User",
                null,
                null
        );
        UserCreationPolicy conflictPolicy = UserCreationPolicy.activeUser();
        UserEntity existingUser = userFactory.create(conflictSpec, conflictPolicy);
        userRepository.save(existingUser);

        // Act & Assert
        assertThatThrownBy(() -> adminBootstrapService.synchronize())
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("Username 'testadmin' is already used");
    }

    @Test
    void bootstrap_throws_whenDeletedUserReservesIdentifier() {
        // Arrange: use createTestAdminWithoutRole so the soft-delete can succeed.
        // AdministratorIntegrityService refuses to soft-delete the last SYSTEM_ADMIN
        // account, so the fixture here must NOT hold SYSTEM_ADMIN at soft-delete time.
        // The pre-existing version of this test passed only because the role was
        // never assigned in the first place; with createTestAdmin now assigning
        // SYSTEM_ADMIN, the soft-delete would throw CannotDeleteLastSystemAdminException.
        UserEntity deletedAdmin = createTestAdminWithoutRole("testadmin", "testadmin@schoolpoint.local");
        userRepository.saveAndFlush(deletedAdmin);
        userLifecycleService.softDelete(deletedAdmin, "Test fixture: soft-deleted for identifier reservation test", null);

        // Act & Assert
        assertThatThrownBy(() -> adminBootstrapService.synchronize())
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("already used")
                .hasMessageContaining("deleted accounts permanently reserve identifiers");
    }

    @Test
    void bootstrap_throws_whenPasswordTooShort() {
        // Arrange
        AdminProperties weakPasswordProps = new AdminProperties(
                "testadmin",
                "testadmin@schoolpoint.local",
                "short",
                "Test Administrator",
                false,
                true,
                true
        );

        AdminBootstrapService weakPasswordService = createService(weakPasswordProps);

        // Act & Assert
        assertThatThrownBy(() -> weakPasswordService.synchronize())
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("at least 12 characters long");
    }

    @Test
    void bootstrap_throws_whenPasswordMissingComplexity() {
        // Arrange
        AdminProperties weakPasswordProps = new AdminProperties(
                "testadmin",
                "testadmin@schoolpoint.local",
                "alllowercasewords",
                "Test Administrator",
                false,
                true,
                true
        );

        AdminBootstrapService weakPasswordService = createService(weakPasswordProps);

        // Act & Assert
        assertThatThrownBy(() -> weakPasswordService.synchronize())
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("uppercase letter");
    }

    @Test
    void bootstrap_allowsWeakPassword_whenConfigured() {
        // Arrange
        AdminProperties weakPasswordProps = new AdminProperties(
                "testadmin",
                "testadmin@schoolpoint.local",
                "weak",
                "Test Administrator",
                false,
                false,
                true
        );

        AdminBootstrapService weakPasswordService = createService(weakPasswordProps);

        // Act
        AdminSynchronizationResult result = weakPasswordService.synchronize();

        // Assert
        assertThat(result.status()).isEqualTo(AdminSynchronizationStatus.CREATED);
    }

    @Test
    void bootstrap_normalizesIdentifiers() {
        // Arrange
        AdminProperties mixedCaseProps = new AdminProperties(
                "TestAdmin",  // should be normalized to testadmin
                "TestAdmin@SchoolPoint.Local",  // should be normalized to testadmin@schoolpoint.local
                "TestPassword123!",
                "Test Administrator",
                false,
                false,
                true
        );

        AdminBootstrapService mixedCaseService = createService(mixedCaseProps);

        // Act
        AdminSynchronizationResult result = mixedCaseService.synchronize();

        // Assert
        assertThat(result.status()).isEqualTo(AdminSynchronizationStatus.CREATED);

        UserEntity admin = userRepository.findNonDeletedByUsername("testadmin").orElseThrow();
        assertThat(admin.getUsername()).isEqualTo("testadmin");
        assertThat(admin.getEmail()).isEqualTo("testadmin@schoolpoint.local");
    }

    @Test
    void bootstrapCoordinator_createsAdmin_onStartup() {
        bootstrapCoordinator.run(new DefaultApplicationArguments(new String[0]));

        UserEntity admin = userRepository.findNonDeletedByUsername("testadmin").orElseThrow();
        assertThat(admin.getEmail()).isEqualTo("testadmin@schoolpoint.local");
        assertThat(admin.getDisplayName()).isEqualTo("Test Administrator");
        assertThat(admin.getRole()).isNotNull();
        assertThat(admin.getStatus()).isEqualTo(UserStatus.ACTIVE);

        assertAllActivePermissionsAssigned();
    }

    @Test
    void bootstrapCoordinator_handlesGracefully_onSubsequentRuns() {
        bootstrapCoordinator.run(new DefaultApplicationArguments(new String[0]));

        Set<Long> afterFirstRun = rolePermissionRepository.findPermissionIdsByRoleId(
                roleRepository.findByCode(RoleCode.SYSTEM_ADMIN).orElseThrow().getId());

        bootstrapCoordinator.run(new DefaultApplicationArguments(new String[0]));

        UserEntity admin = userRepository.findNonDeletedByUsername("testadmin").orElseThrow();
        assertThat(admin.getEmail()).isEqualTo("testadmin@schoolpoint.local");

        Set<Long> afterSecondRun = rolePermissionRepository.findPermissionIdsByRoleId(
                roleRepository.findByCode(RoleCode.SYSTEM_ADMIN).orElseThrow().getId());
        assertThat(afterSecondRun)
                .as("Subsequent bootstrap run must not change role_permissions")
                .containsExactlyInAnyOrderElementsOf(afterFirstRun);
    }

    @Test
    void bootstrap_preservesUserChangedDisplayName_acrossRestarts() {
        // SECURITY REGRESSION: bootstrap must NOT overwrite the user's displayName
        // even when the config provides a different value. displayName is user
        // profile data; if the operator wants to change it they should do it
        // through the admin UI, not by editing application.yml.

        // Arrange: admin with operator-chosen displayName, plus the SYSTEM_ADMIN role
        // already assigned so bootstrap skips and does not attempt creation.
        UserEntity existingAdmin = createTestAdmin("testadmin", "testadmin@schoolpoint.local");
        existingAdmin.updatePersonalInfo("Operator-chosen display name", null, null, null, null, null);
        String originalHash = existingAdmin.getPasswordHash();
        userRepository.save(existingAdmin);

        // Override configuration with a different displayName (and password
        // to make the regression attempt obvious)
        AdminProperties newDisplayNameProps = new AdminProperties(
                "testadmin",
                "testadmin@schoolpoint.local",
                "DifferentConfigPassword!",
                "Config Display Name",
                true,
                false,
                true
        );

        AdminBootstrapService syncService = createService(newDisplayNameProps);

        // Act
        AdminSynchronizationResult result = syncService.synchronize();

        // Assert: SKIPPED, no overwrite
        assertThat(result.status()).isEqualTo(AdminSynchronizationStatus.SKIPPED);
        assertThat(result.code()).isEqualTo(AdminSynchronizationCode.ADMIN_SYNC_SKIPPED);

        UserEntity admin = userRepository.findNonDeletedByUsername("testadmin").orElseThrow();
        assertThat(admin.getDisplayName())
                .as("Operator-chosen displayName must be preserved")
                .isEqualTo("Operator-chosen display name");
        assertThat(admin.getPasswordHash())
                .as("Password must be preserved")
                .isEqualTo(originalHash);
        assertThat(passwordEncoder.matches("DifferentConfigPassword!", admin.getPasswordHash()))
                .as("Config password must NOT work")
                .isFalse();
    }

    @Test
    void bootstrap_preservesUserChangedPassword_acrossRestarts() {
        // THE core regression test for the critical security defect.
        // Reproduces: admin logs in with bootstrap password, changes it,
        // app is restarted, the NEW password must still work and the
        // OLD (config) password must NOT work.

        // Arrange: admin created with the bootstrap password, then changed it
        UserEntity existingAdmin = createTestAdmin("testadmin", "testadmin@schoolpoint.local");
        String userChosenPassword = "UserChosenPassword#2026";
        existingAdmin.updatePassword(passwordEncoder.encode(userChosenPassword), java.time.Instant.now());
        String originalHash = existingAdmin.getPasswordHash();
        Long originalTokenVersion = existingAdmin.getTokenVersion();
        userRepository.saveAndFlush(existingAdmin);

        // Override configuration with a DIFFERENT password (this would have
        // reverted the user-chosen password in the buggy implementation)
        AdminProperties newConfigProps = new AdminProperties(
                "testadmin",
                "testadmin@schoolpoint.local",
                "DifferentConfigPassword!",
                "Test Administrator",
                true,
                false,
                true
        );

        AdminBootstrapService syncService = createService(newConfigProps);

        // Act
        AdminSynchronizationResult result = syncService.synchronize();

        // Assert
        assertThat(result.status()).isEqualTo(AdminSynchronizationStatus.SKIPPED);

        UserEntity admin = userRepository.findNonDeletedByUsername("testadmin").orElseThrow();
        assertThat(admin.getPasswordHash())
                .as("Password hash must be byte-for-byte preserved")
                .isEqualTo(originalHash);
        assertThat(passwordEncoder.matches(userChosenPassword, admin.getPasswordHash()))
                .as("User-chosen password must still work after restart")
                .isTrue();
        assertThat(passwordEncoder.matches("DifferentConfigPassword!", admin.getPasswordHash()))
                .as("Config password must NOT work after restart")
                .isFalse();
        assertThat(admin.getTokenVersion())
                .as("tokenVersion must not be bumped by bootstrap")
                .isEqualTo(originalTokenVersion);
    }

    @Test
    void bootstrap_preservesUserChangedEmail_acrossRestarts() {
        // SECURITY REGRESSION: bootstrap must NOT revert the email of an
        // existing administrator to the value in application.yml. Scenario 4
        // of the security incident: operator changes admin's email in DB,
        // restarts, email must still be the new one.

        // Arrange: admin with user-changed email
        UserEntity existingAdmin = createTestAdmin("testadmin", "user-changed@schoolpoint.local");
        userRepository.saveAndFlush(existingAdmin);

        // Configuration says email is something else entirely
        AdminProperties newConfigProps = new AdminProperties(
                "testadmin",
                "config-email@schoolpoint.local",
                "TestPassword123!",
                "Test Administrator",
                true,
                false,
                true
        );

        AdminBootstrapService syncService = createService(newConfigProps);

        // Act
        AdminSynchronizationResult result = syncService.synchronize();

        // Assert
        assertThat(result.status()).isEqualTo(AdminSynchronizationStatus.SKIPPED);

        UserEntity admin = userRepository.findNonDeletedByUsername("testadmin").orElseThrow();
        assertThat(admin.getEmail())
                .as("Email must be preserved as user data")
                .isEqualTo("user-changed@schoolpoint.local");
    }

    @Test
    void bootstrap_preservesMustChangePasswordFlag_acrossRestarts() {
        // SECURITY REGRESSION: bootstrap must NOT flip mustChangePassword back
        // to true after the user has already changed their password. The user
        // has proven their identity; forcing another password change is wrong.

        // Arrange: admin in normal state (already changed password, mustChangePassword=false)
        UserEntity existingAdmin = createTestAdmin("testadmin", "testadmin@schoolpoint.local");
        // createTestAdmin uses UserCreationPolicy.activeUser() so mustChangePassword=false
        assertThat(existingAdmin.isMustChangePassword()).isFalse();
        userRepository.saveAndFlush(existingAdmin);

        AdminProperties newConfigProps = new AdminProperties(
                "testadmin",
                "testadmin@schoolpoint.local",
                "TestPassword123!",
                "Test Administrator",
                true,
                false,
                true
        );

        AdminBootstrapService syncService = createService(newConfigProps);

        // Act
        syncService.synchronize();

        // Assert
        UserEntity admin = userRepository.findNonDeletedByUsername("testadmin").orElseThrow();
        assertThat(admin.isMustChangePassword())
                .as("mustChangePassword must remain false — user has already completed the flow")
                .isFalse();
    }

    @Test
    void bootstrap_preservesBootstrapAccountFlag_acrossRestarts() {
        // SECURITY REGRESSION: bootstrapAccount is a stable flag set at creation
        // time. It must NOT be flipped back to true by bootstrap on subsequent
        // restarts. (The previous buggy implementation re-set it to true
        // unconditionally, hiding the fact that an admin was no longer a true
        // "bootstrap" account.)

        // Arrange: admin with bootstrapAccount=false (e.g. after migration)
        UserEntity existingAdmin = createTestAdmin("testadmin", "testadmin@schoolpoint.local");
        org.springframework.test.util.ReflectionTestUtils.setField(existingAdmin, "bootstrapAccount", false);
        userRepository.saveAndFlush(existingAdmin);

        AdminProperties newConfigProps = new AdminProperties(
                "testadmin",
                "testadmin@schoolpoint.local",
                "TestPassword123!",
                "Test Administrator",
                true,
                false,
                true
        );

        AdminBootstrapService syncService = createService(newConfigProps);

        // Act
        syncService.synchronize();

        // Assert
        UserEntity admin = userRepository.findNonDeletedByUsername("testadmin").orElseThrow();
        assertThat(admin.isBootstrapAccount())
                .as("bootstrapAccount must be preserved as user data")
                .isFalse();
    }

    private UserEntity createTestAdmin(String username, String email) {
        UserCreationSpec spec = new UserCreationSpec(
                username,
                email,
                passwordEncoder.encode("TestPassword123!"),
                "Test Administrator",
                null,
                null
        );
        UserCreationPolicy policy = UserCreationPolicy.activeUser();
        UserEntity user = userFactory.create(spec, policy);
        user.setRole(roleRepository.findByCode(RoleCode.SYSTEM_ADMIN).orElseThrow());
        return user;
    }

    private UserEntity createTestAdminWithoutRole(String username, String email) {
        UserCreationSpec spec = new UserCreationSpec(
                username,
                email,
                passwordEncoder.encode("TestPassword123!"),
                "Test Administrator",
                null,
                null
        );
        UserCreationPolicy policy = UserCreationPolicy.activeUser();
        UserEntity user = userFactory.create(spec, policy);
        // Explicitly ensure no role
        user.setRole(null);
        return user;
    }

    private void assertAllActivePermissionsAssigned() {
        RoleEntity systemAdmin = roleRepository.findByCode(RoleCode.SYSTEM_ADMIN).orElseThrow();
        List<PermissionEntity> allActive = permissionRepository.findByActiveTrue();
        Set<Long> assignedIds = rolePermissionRepository.findPermissionIdsByRoleId(systemAdmin.getId());
        assertThat(assignedIds)
                .as("SYSTEM_ADMIN must have all active permissions assigned")
                .hasSameSizeAs(allActive)
                .containsAll(allActive.stream().map(PermissionEntity::getId).toList());
    }

    private AdminBootstrapService createService(AdminProperties properties) {
        return new AdminBootstrapService(
                userRepository,
                passwordService,
                properties,
                userFactory,
                roleRepository,
                userPreferenceService,
                rolePermissionAssignmentService,
                environment
        );
    }
}
