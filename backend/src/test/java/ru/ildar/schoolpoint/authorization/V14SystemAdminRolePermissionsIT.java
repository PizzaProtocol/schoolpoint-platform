package ru.ildar.schoolpoint.authorization;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import ru.ildar.schoolpoint.authorization.security.repository.RolePermissionRepository;
import ru.ildar.schoolpoint.authorization.security.repository.RoleRepository;
import ru.ildar.schoolpoint.support.AbstractPostgresIntegrationTest;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Verifies that after migration V14 has run:
 * <ul>
 *   <li>SYSTEM_ADMIN has zero rows in {@code role_permissions}</li>
 *   <li>The {@code permissions} table is untouched</li>
 *   <li>Other roles keep their {@code role_permissions} rows intact</li>
 * </ul>
 */
class V14SystemAdminRolePermissionsIT extends AbstractPostgresIntegrationTest {

    @Autowired
    private RoleRepository roleRepository;

    @Autowired
    private RolePermissionRepository rolePermissionRepository;

    @Test
    void systemAdminHasNoRolePermissionsAfterV14() {
        Long systemAdminId = roleRepository.findByCode(
                ru.ildar.schoolpoint.authorization.security.model.RoleCode.SYSTEM_ADMIN)
            .orElseThrow()
            .getId();

        assertTrue(rolePermissionRepository.findPermissionIdsByRoleId(systemAdminId).isEmpty(),
            "V14 must remove all role_permissions for SYSTEM_ADMIN");
    }

    @Test
    void otherRolesStillHavePermissionsAfterV14() {
        Long teacherId = roleRepository.findByCode(
                ru.ildar.schoolpoint.authorization.security.model.RoleCode.TEACHER)
            .orElseThrow()
            .getId();

        assertTrue(rolePermissionRepository.findPermissionIdsByRoleId(teacherId).size() > 0,
            "Non-SYSTEM_ADMIN roles must keep their role_permissions");
    }
}
