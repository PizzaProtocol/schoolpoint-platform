package ru.ildar.schoolpoint.user.provisioning;

import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;

import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Detects RoleCode drift.
 *
 * <p>If a new RoleCode value is added, this test fails until the
 * provisioning whitelist policy is reviewed and updated accordingly.
 */
class ProvisionableRolesCompletenessTest {

    private static final Set<RoleCode> PROVISIONABLE_ROLES = Set.of(
        RoleCode.TEACHER,
        RoleCode.STUDENT,
        RoleCode.PARENT,
        RoleCode.ADMINISTRATOR,
        RoleCode.CONTENT_MANAGER
    );

    private static final Set<RoleCode> EXPLICITLY_EXCLUDED = Set.of(
        RoleCode.SYSTEM_ADMIN
    );

    @Test
    void everyRoleCodeIsEitherProvisionableOrExplicitlyExcluded() {
        for (RoleCode role : RoleCode.values()) {
            assertThat(PROVISIONABLE_ROLES.contains(role) || EXPLICITLY_EXCLUDED.contains(role))
                .as("Role %s must be added to PROVISIONABLE_ROLES or EXPLICITLY_EXCLUDED", role)
                .isTrue();
        }
    }

    @Test
    void provisionableRolesMatchPolicy() {
        assertThat(UserProvisioningPolicy.getProvisionableRoles())
            .containsExactlyInAnyOrderElementsOf(PROVISIONABLE_ROLES);
    }

    @Test
    void systemAdminIsNotProvisionable() {
        assertThat(UserProvisioningPolicy.isProvisionable(RoleCode.SYSTEM_ADMIN)).isFalse();
    }

    @Test
    void administratorIsProvisionable() {
        assertThat(UserProvisioningPolicy.isProvisionable(RoleCode.ADMINISTRATOR)).isTrue();
    }
}
