package ru.ildar.schoolpoint.bootstrap;

import jakarta.annotation.PostConstruct;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Import;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.TestPropertySource;
import ru.ildar.schoolpoint.authorization.security.entity.PermissionEntity;
import ru.ildar.schoolpoint.authorization.security.entity.RoleEntity;
import ru.ildar.schoolpoint.authorization.security.model.PermissionCategory;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.authorization.security.repository.PermissionRepository;
import ru.ildar.schoolpoint.authorization.security.repository.RoleRepository;
import ru.ildar.schoolpoint.support.BaseIntegrationTest;
import ru.ildar.schoolpoint.user.entity.UserCreationPolicy;
import ru.ildar.schoolpoint.user.entity.UserCreationSpec;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.entity.UserFactory;
import ru.ildar.schoolpoint.user.repository.PasswordHistoryRepository;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * This test protects the bootstrap password contract.
 * If it fails, somebody changed the bootstrap security model.
 * Bootstrap must never modify credentials
 * of an existing administrator.
 *
 * <p>Scenario: create the admin, snapshot credential state
 * (password hash, mustChangePassword, password history, tokenVersion),
 * re-run bootstrap several times ("restarts"), and assert that
 * absolutely nothing changed.
 */
@TestPropertySource(properties = {
        "app.admin.username=contractadmin",
        "app.admin.email=contractadmin@schoolpoint.local",
        "app.admin.password=ContractPassword#2026",
        "app.admin.display-name=Contract Administrator",
        "app.admin.sync-on-startup=true",
        "app.admin.enabled=true"
})
@Import(BootstrapPasswordContractTest.RolesTestConfig.class)
class BootstrapPasswordContractTest extends BaseIntegrationTest {

    private static final String USERNAME = "contractadmin";
    private static final String CONFIG_PASSWORD = "ContractPassword#2026";

    @Autowired
    private AdminBootstrapService adminBootstrapService;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private PasswordHistoryRepository passwordHistoryRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private UserFactory userFactory;

    @Autowired
    private RoleRepository roleRepository;

    @PersistenceContext
    private EntityManager entityManager;

    @BeforeEach
    void cleanDatabase() {
        entityManager.createNativeQuery("DELETE FROM user_preferences").executeUpdate();
        entityManager.createNativeQuery("DELETE FROM users").executeUpdate();
    }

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
                        .build());
            }
            if (permissionRepository.findByCode("CONTRACT_TEST_PERM").isEmpty()) {
                permissionRepository.save(PermissionEntity.builder()
                        .code("CONTRACT_TEST_PERM")
                        .name("Contract Test Permission")
                        .shortDescription("Seed permission for bootstrap password contract test")
                        .longDescription("Seed permission for bootstrap password contract test")
                        .category(PermissionCategory.WORKSPACE)
                        .domain(ru.ildar.schoolpoint.authorization.security.model.PermissionDomain.WORKSPACE)
                        .active(true)
                        .assignable(true)
                        .build());
            }
        }
    }

    @Test
    @DisplayName("Repeated bootstrap restarts never change credential state of the created admin")
    void bootstrap_restarts_neverChangeCredentialState() {
        // First run: bootstrap creates the admin (the only moment the password is used)
        AdminSynchronizationResult firstRun = adminBootstrapService.synchronize();
        assertThat(firstRun.status()).isEqualTo(AdminSynchronizationStatus.CREATED);
        assertThat(firstRun.code()).isEqualTo(AdminSynchronizationCode.ADMIN_CREATED);

        UserEntity admin = reload(USERNAME);
        CredentialSnapshot snapshot = CredentialSnapshot.of(admin, historyCount(admin));

        // Several restarts
        for (int i = 0; i < 5; i++) {
            AdminSynchronizationResult result = adminBootstrapService.synchronize();
            assertThat(result.status())
                    .as("restart #%d: existing admin must be preserved, never re-created", i + 1)
                    .isIn(AdminSynchronizationStatus.SKIPPED, AdminSynchronizationStatus.UPDATED);
        }

        // Nothing may change: hash, mustChangePassword, history, tokenVersion, bootstrapAccount
        UserEntity after = reload(USERNAME);
        assertThat(after.getPasswordHash())
                .as("passwordHash must never change across bootstrap restarts")
                .isEqualTo(snapshot.passwordHash());
        assertThat(after.isMustChangePassword())
                .as("mustChangePassword must never change across bootstrap restarts")
                .isEqualTo(snapshot.mustChangePassword());
        assertThat(historyCount(after))
                .as("password_history must never gain entries from bootstrap")
                .isEqualTo(snapshot.historyCount());
        assertThat(after.getTokenVersion())
                .as("tokenVersion must never be bumped by bootstrap")
                .isEqualTo(snapshot.tokenVersion());
        assertThat(after.isBootstrapAccount())
                .as("bootstrapAccount must never change across bootstrap restarts")
                .isEqualTo(snapshot.bootstrapAccount());
    }

    @Test
    @DisplayName("Admin whose password still equals the config value keeps mustChangePassword=false")
    void bootstrap_neverTouchesMustChangePassword_whenConfigPasswordStillMatches() {
        // SECURITY REGRESSION: even if the existing admin's current password
        // is byte-identical to the configured bootstrap password, bootstrap
        // must NOT flip mustChangePassword or modify anything else.
        UserEntity existing = createActiveAdmin();
        userRepository.saveAndFlush(existing);
        assertThat(existing.isMustChangePassword()).isFalse();

        UserEntity before = reload(USERNAME);
        CredentialSnapshot snapshot = CredentialSnapshot.of(before, historyCount(before));

        for (int i = 0; i < 3; i++) {
            adminBootstrapService.synchronize();
        }

        UserEntity after = reload(USERNAME);
        assertThat(after.getPasswordHash())
                .as("passwordHash must be byte-for-byte preserved")
                .isEqualTo(snapshot.passwordHash());
        assertThat(after.isMustChangePassword())
                .as("bootstrap must never set mustChangePassword=true on an existing admin")
                .isFalse();
        assertThat(historyCount(after))
                .as("bootstrap must never write into password_history")
                .isEqualTo(snapshot.historyCount());
        assertThat(passwordEncoder.matches(CONFIG_PASSWORD, after.getPasswordHash()))
                .as("config password must still authenticate — state was not re-encoded")
                .isTrue();
    }

    private UserEntity createActiveAdmin() {
        UserCreationSpec spec = new UserCreationSpec(
                USERNAME,
                "contractadmin@schoolpoint.local",
                passwordEncoder.encode(CONFIG_PASSWORD),
                "Contract Administrator",
                null,
                null
        );
        UserEntity user = userFactory.create(spec, UserCreationPolicy.activeUser());
        user.setRole(roleRepository.findByCode(RoleCode.SYSTEM_ADMIN).orElseThrow());
        return user;
    }

    private UserEntity reload(String username) {
        entityManager.clear();
        return userRepository.findNonDeletedByUsername(username).orElseThrow();
    }

    private int historyCount(UserEntity user) {
        return passwordHistoryRepository.findByUserIdOrderByChangedAtDesc(user.getId()).size();
    }

    private record CredentialSnapshot(
            String passwordHash,
            boolean mustChangePassword,
            int historyCount,
            Long tokenVersion,
            boolean bootstrapAccount) {

        static CredentialSnapshot of(UserEntity user, int historyCount) {
            return new CredentialSnapshot(
                    user.getPasswordHash(),
                    user.isMustChangePassword(),
                    historyCount,
                    user.getTokenVersion(),
                    user.isBootstrapAccount());
        }
    }
}
