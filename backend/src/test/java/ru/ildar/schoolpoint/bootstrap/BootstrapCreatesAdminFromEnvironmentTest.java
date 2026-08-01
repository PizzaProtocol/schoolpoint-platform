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
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.TestPropertySource;
import ru.ildar.schoolpoint.authorization.security.entity.PermissionEntity;
import ru.ildar.schoolpoint.authorization.security.entity.RoleEntity;
import ru.ildar.schoolpoint.authorization.security.model.PermissionCategory;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.authorization.security.repository.PermissionRepository;
import ru.ildar.schoolpoint.authorization.security.repository.RoleRepository;
import ru.ildar.schoolpoint.support.BaseIntegrationTest;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * This test protects the bootstrap password contract.
 * If it fails, somebody changed the bootstrap security model.
 * Bootstrap must never modify credentials of an existing administrator.
 *
 * <p>Additional guard: the bootstrap password must come EXCLUSIVELY from the
 * {@code BOOTSTRAP_ADMIN_INITIAL_PASSWORD} environment variable. Here the
 * placeholder is resolved from a simulated environment — no hardcoded value.
 */
@TestPropertySource(properties = {
        "app.admin.username=envadmin",
        "app.admin.email=envadmin@schoolpoint.local",
        "app.admin.password=${BOOTSTRAP_ADMIN_INITIAL_PASSWORD}",
        "app.admin.display-name=Environment Administrator",
        "app.admin.sync-on-startup=true",
        "app.admin.enabled=true"
})
@Import(BootstrapCreatesAdminFromEnvironmentTest.RolesTestConfig.class)
class BootstrapCreatesAdminFromEnvironmentTest extends BaseIntegrationTest {

    private static final String ENV_PASSWORD = "EnvPassword#2026!";
    private static final String USERNAME = "envadmin";

    @Autowired
    private AdminBootstrapService adminBootstrapService;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @PersistenceContext
    private EntityManager entityManager;

    @DynamicPropertySource
    static void environmentPassword(DynamicPropertyRegistry registry) {
        registry.add("BOOTSTRAP_ADMIN_INITIAL_PASSWORD", () -> ENV_PASSWORD);
    }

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
            if (permissionRepository.findByCode("ENV_TEST_PERM").isEmpty()) {
                permissionRepository.save(PermissionEntity.builder()
                        .code("ENV_TEST_PERM")
                        .name("Env Test Permission")
                        .shortDescription("Seed permission for env bootstrap password test")
                        .longDescription("Seed permission for env bootstrap password test")
                        .category(PermissionCategory.WORKSPACE)
                        .domain(ru.ildar.schoolpoint.authorization.security.model.PermissionDomain.WORKSPACE)
                        .active(true)
                        .assignable(true)
                        .build());
            }
        }
    }

    @Test
    @DisplayName("Admin is created with the password from BOOTSTRAP_ADMIN_INITIAL_PASSWORD")
    void adminIsCreatedWithPasswordFromEnvironmentVariable() {
        AdminSynchronizationResult result = adminBootstrapService.synchronize();

        assertThat(result.status()).isEqualTo(AdminSynchronizationStatus.CREATED);
        assertThat(result.code()).isEqualTo(AdminSynchronizationCode.ADMIN_CREATED);

        UserEntity admin = userRepository.findNonDeletedByUsername(USERNAME).orElseThrow();
        assertThat(passwordEncoder.matches(ENV_PASSWORD, admin.getPasswordHash()))
                .as("admin must authenticate with the environment-provided password")
                .isTrue();
        assertThat(passwordEncoder.matches("Qwerty123123!", admin.getPasswordHash()))
                .as("the known local default password must NOT work — env var wins")
                .isFalse();
        assertThat(admin.isMustChangePassword())
                .as("initial creation must force a password change on first login")
                .isTrue();
        assertThat(admin.isBootstrapAccount()).isTrue();
    }
}
