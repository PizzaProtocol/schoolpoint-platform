package ru.ildar.schoolpoint.bootstrap;

import jakarta.annotation.PostConstruct;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.DefaultApplicationArguments;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataAccessException;
import org.springframework.test.context.TestPropertySource;
import ru.ildar.schoolpoint.authorization.security.entity.PermissionEntity;
import ru.ildar.schoolpoint.authorization.security.entity.RoleEntity;
import ru.ildar.schoolpoint.authorization.security.model.PermissionCategory;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.authorization.security.repository.PermissionRepository;
import ru.ildar.schoolpoint.authorization.security.repository.RolePermissionRepository;
import ru.ildar.schoolpoint.authorization.security.repository.RoleRepository;
import ru.ildar.schoolpoint.support.BaseIntegrationTest;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.entity.UserStatus;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;

/**
 * Regression test for the startup crash caused by
 * {@code org.hibernate.TransientPropertyValueException} in
 * {@link AdminBootstrapService#synchronize()}.
 *
 * <p>The original bug:
 * <pre>
 * UserEntity admin = userFactory.create(spec, policy); // transient, no id
 * user.setRole(role);                                    // now done via aggregate
 * userRepository.save(admin);
 * </pre>
 *
 * <p>This test boots the full Spring context against H2, asserts that the
 * bootstrap creates the admin in a single transaction, and that the role
 * assignment is persisted together with the user. It does NOT seed
 * any users beforehand, so it reproduces the original "cold start" failure.
 */
@TestPropertySource(properties = {
        "app.admin.username=admin",
        "app.admin.email=admin@schoolpoint.local",
        "app.admin.password=BootstrapAdmin#2026",
        "app.admin.display-name=System Administrator",
        "app.admin.sync-on-startup=true",
        "app.admin.allow-insecure-passwords=false",
        "app.admin.enabled=true"
})
@Import(AdminBootstrapEmptyDatabaseIT.RolesTestConfig.class)
@DisplayName("AdminBootstrapService cold-start: empty DB -> admin + SYSTEM_ADMIN role")
class AdminBootstrapEmptyDatabaseIT extends BaseIntegrationTest {

    @Autowired
    private AdminBootstrapService adminBootstrapService;

    @Autowired
    private BootstrapCoordinator bootstrapCoordinator;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private RoleRepository roleRepository;

    @Autowired
    private PermissionRepository permissionRepository;

    @Autowired
    private RolePermissionRepository rolePermissionRepository;

    @PersistenceContext
    private EntityManager entityManager;

    @BeforeEach
    void truncateUsers() {
        entityManager.createNativeQuery("DELETE FROM user_preferences").executeUpdate();
        userRepository.deleteAll();
        assertThat(userRepository.count()).isZero();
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
            if (permissionRepository.findByCode("ADMIN_BOOTSTRAP_TEST_PERM").isEmpty()) {
                permissionRepository.save(PermissionEntity.builder()
                        .code("ADMIN_BOOTSTRAP_TEST_PERM")
                        .name("Admin Bootstrap Test Permission")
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

    @AfterEach
    void cleanup() {
        entityManager.createNativeQuery("DELETE FROM user_preferences").executeUpdate();
        userRepository.deleteAll();
    }

    @Test
    @DisplayName("synchronize() does not throw TransientPropertyValueException on empty DB")
    void synchronize_doesNotThrowHibernateExceptionOnEmptyDatabase() {
        assertThatCode(() -> adminBootstrapService.synchronize())
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("synchronize() persists admin user with SYSTEM_ADMIN role in a single transaction")
    void synchronize_createsAdminAndAdminRole() {
        AdminSynchronizationResult result = adminBootstrapService.synchronize();

        assertThat(result.status()).isEqualTo(AdminSynchronizationStatus.CREATED);
        assertThat(result.code()).isEqualTo(AdminSynchronizationCode.ADMIN_CREATED);

        UserEntity admin = userRepository.findNonDeletedByUsername("admin").orElseThrow();
        assertThat(admin.getEmail()).isEqualTo("admin@schoolpoint.local");
        assertThat(admin.getDisplayName()).isEqualTo("System Administrator");
        assertThat(admin.getStatus()).isEqualTo(UserStatus.ACTIVE);
        assertThat(admin.isMustChangePassword()).isTrue();
        assertThat(admin.isBootstrapAccount()).isTrue();

        assertThat(admin.getRole()).isNotNull();
        assertThat(admin.getRole().getCode()).isEqualTo(RoleCode.SYSTEM_ADMIN);

        RoleEntity adminRole = roleRepository.findByCode(RoleCode.SYSTEM_ADMIN).orElseThrow();
        assertThat(admin.getRole().getId()).isEqualTo(adminRole.getId());

        List<PermissionEntity> allActive = permissionRepository.findByActiveTrue();
        Set<Long> assignedIds = rolePermissionRepository.findPermissionIdsByRoleId(adminRole.getId());
        assertThat(assignedIds)
                .as("New SYSTEM_ADMIN must have all active permissions assigned")
                .hasSameSizeAs(allActive)
                .containsAll(allActive.stream().map(PermissionEntity::getId).toList());
    }

    @Test
    @DisplayName("BootstrapCoordinator.run() boots successfully from empty database")
    void bootstrapCoordinator_bootsFromEmptyDatabase() {
        assertThatCode(() -> bootstrapCoordinator.run(new DefaultApplicationArguments(new String[0])))
                .doesNotThrowAnyException();

        UserEntity admin = userRepository.findNonDeletedByUsername("admin").orElseThrow();
        assertThat(admin.getRole().getCode()).isEqualTo(RoleCode.SYSTEM_ADMIN);
        assertThat(admin.getStatus()).isEqualTo(UserStatus.ACTIVE);
    }

    @Test
    @DisplayName("No TransientPropertyValueException or DataIntegrityViolationException is raised")
    void noDataAccessExceptionIsThrown() {
        Throwable caught = null;
        try {
            adminBootstrapService.synchronize();
        } catch (DataAccessException ex) {
            caught = ex;
        } catch (RuntimeException ex) {
            if (ex.getClass().getName().contains("TransientPropertyValueException")) {
                caught = ex;
            } else {
                throw ex;
            }
        }

        assertThat(caught)
                .as("Bootstrap must not raise any Hibernate persistence exception")
                .isNull();
    }
}