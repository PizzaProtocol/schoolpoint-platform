package ru.ildar.schoolpoint.bootstrap;

import jakarta.annotation.PostConstruct;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.TestPropertySource;
import ru.ildar.schoolpoint.authorization.security.entity.PermissionEntity;
import ru.ildar.schoolpoint.authorization.security.entity.RoleEntity;
import ru.ildar.schoolpoint.authorization.security.model.PermissionCategory;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import ru.ildar.schoolpoint.authorization.security.repository.PermissionRepository;
import ru.ildar.schoolpoint.authorization.security.repository.RolePermissionRepository;
import ru.ildar.schoolpoint.authorization.security.repository.RoleRepository;
import ru.ildar.schoolpoint.support.BaseIntegrationTest;
import ru.ildar.schoolpoint.user.entity.UserStatus;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@DisplayName("RolePermissionAssignmentService: permission assignment during admin creation")
@TestPropertySource(properties = {
        "app.admin.username=permtestadmin",
        "app.admin.email=permtestadmin@schoolpoint.local",
        "app.admin.password=TestPassword123!",
        "app.admin.display-name=Permission Test Administrator",
        "app.admin.sync-on-startup=true",
        "app.admin.allow-insecure-passwords=false",
        "app.admin.enabled=true"
})
@Import(RolePermissionAssignmentIT.RolesAndPermissionsTestConfig.class)
class RolePermissionAssignmentIT extends BaseIntegrationTest {

    private static final String SEED_PERMISSION_1 = "ASSIGNMENT_TEST_PERM_1";
    private static final String SEED_PERMISSION_2 = "ASSIGNMENT_TEST_PERM_2";

    @TestConfiguration
    static class RolesAndPermissionsTestConfig {

        @Autowired
        private RoleRepository roleRepository;

        @Autowired
        private PermissionRepository permissionRepository;

        @PostConstruct
        void seedRolesAndPermissions() {
            if (roleRepository.findByCode(RoleCode.SYSTEM_ADMIN).isEmpty()) {
                roleRepository.save(RoleEntity.builder()
                        .code(RoleCode.SYSTEM_ADMIN)
                        .build());
            }
            if (permissionRepository.findByCode(SEED_PERMISSION_1).isEmpty()) {
                permissionRepository.save(PermissionEntity.builder()
                        .code(SEED_PERMISSION_1)
                        .name("Assignment Test Permission 1")
                        .shortDescription("Base test permission for assignment IT")
                        .longDescription("Base test permission for assignment IT")
                        .category(PermissionCategory.WORKSPACE)
                        .domain(ru.ildar.schoolpoint.authorization.security.model.PermissionDomain.WORKSPACE)
                        .active(true)
                        .assignable(true)
                        .build());
            }
            if (permissionRepository.findByCode(SEED_PERMISSION_2).isEmpty()) {
                permissionRepository.save(PermissionEntity.builder()
                        .code(SEED_PERMISSION_2)
                        .name("Assignment Test Permission 2")
                        .shortDescription("Base test permission for assignment IT")
                        .longDescription("Base test permission for assignment IT")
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
    private RoleRepository roleRepository;

    @Autowired
    private PermissionRepository permissionRepository;

    @Autowired
    private RolePermissionRepository rolePermissionRepository;

    @Autowired
    private UserRepository userRepository;

    @PersistenceContext
    private EntityManager entityManager;

    @BeforeEach
    void setUp() {
        rolePermissionRepository.deleteAllByRoleId(
                roleRepository.findByCode(RoleCode.SYSTEM_ADMIN).orElseThrow().getId());
        entityManager.createNativeQuery("DELETE FROM user_preferences").executeUpdate();
        userRepository.deleteAll();
    }

    private Set<Long> assignedPermissionIds() {
        RoleEntity systemAdmin = roleRepository.findByCode(RoleCode.SYSTEM_ADMIN).orElseThrow();
        return rolePermissionRepository.findPermissionIdsByRoleId(systemAdmin.getId());
    }

    @Test
    @DisplayName("New SYSTEM_ADMIN gets all active permissions at creation")
    void newAdminGetsAllActivePermissions() {
        AdminSynchronizationResult result = adminBootstrapService.synchronize();

        assertThat(result.status()).isEqualTo(AdminSynchronizationStatus.CREATED);

        RoleEntity systemAdmin = roleRepository.findByCode(RoleCode.SYSTEM_ADMIN).orElseThrow();
        List<PermissionEntity> allActive = permissionRepository.findByActiveTrue();
        Set<Long> assignedIds = rolePermissionRepository.findPermissionIdsByRoleId(systemAdmin.getId());

        assertThat(assignedIds)
                .as("New SYSTEM_ADMIN must have all active permissions assigned")
                .hasSameSizeAs(allActive)
                .containsAll(allActive.stream().map(PermissionEntity::getId).toList());
    }

    @Test
    @DisplayName("Repeated bootstrap does not change role_permissions")
    void repeatedSyncDoesNotChangeRolePermissions() {
        adminBootstrapService.synchronize();

        Set<Long> afterFirstSync = assignedPermissionIds();

        adminBootstrapService.synchronize();

        Set<Long> afterSecondSync = assignedPermissionIds();

        assertThat(afterSecondSync)
                .as("Repeated bootstrap must not change assigned permissions")
                .containsExactlyInAnyOrderElementsOf(afterFirstSync);
    }

    @Test
    @DisplayName("Bootstrap does not create second SYSTEM_ADMIN when one already exists")
    void bootstrapDoesNotCreateDuplicateAdmin() {
        AdminSynchronizationResult firstResult = adminBootstrapService.synchronize();
        assertThat(firstResult.status()).isEqualTo(AdminSynchronizationStatus.CREATED);

        long adminCountAfterCreation = userRepository.countByRoleCodeAndStatusNot(
                RoleCode.SYSTEM_ADMIN, UserStatus.DELETED);

        AdminSynchronizationResult secondResult = adminBootstrapService.synchronize();

        assertThat(secondResult.status()).isEqualTo(AdminSynchronizationStatus.SKIPPED);
        assertThat(secondResult.code()).isEqualTo(AdminSynchronizationCode.ADMIN_SYNC_SKIPPED);

        long adminCountAfterSecondRun = userRepository.countByRoleCodeAndStatusNot(
                RoleCode.SYSTEM_ADMIN, UserStatus.DELETED);
        assertThat(adminCountAfterSecondRun)
                .as("Bootstrap must not create a second SYSTEM_ADMIN")
                .isEqualTo(adminCountAfterCreation);
    }

    @Test
    @DisplayName("No active permissions throws IllegalStateException during creation")
    void noActivePermissions_throwsException() {
        List<PermissionEntity> allActive = permissionRepository.findByActiveTrue();
        allActive.forEach(p -> p.setActive(false));
        permissionRepository.saveAll(allActive);
        permissionRepository.flush();

        assertThatThrownBy(() -> adminBootstrapService.synchronize())
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("No active permissions found");

        allActive.forEach(p -> p.setActive(true));
        permissionRepository.saveAll(allActive);
        permissionRepository.flush();
    }
}
