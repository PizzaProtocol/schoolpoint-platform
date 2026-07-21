package ru.ildar.schoolpoint.user.provisioning;

import ru.ildar.schoolpoint.authorization.security.model.RoleCode;

import java.util.EnumSet;
import java.util.Set;

/**
 * Defines which roles can be created through administrative provisioning.
 *
 * <p>SYSTEM_ADMIN is deliberately excluded — it has its own dedicated creation flow.
 * All other roles (including ADMINISTRATOR for content staff) can be provisioned.
 */
public final class UserProvisioningPolicy {

    private static final Set<RoleCode> PROVISIONABLE_ROLES = EnumSet.of(
        RoleCode.TEACHER,
        RoleCode.STUDENT,
        RoleCode.PARENT,
        RoleCode.ADMINISTRATOR,
        RoleCode.CONTENT_MANAGER
    );

    private UserProvisioningPolicy() {
    }

    public static boolean isProvisionable(RoleCode roleCode) {
        return PROVISIONABLE_ROLES.contains(roleCode);
    }

    public static Set<RoleCode> getProvisionableRoles() {
        return PROVISIONABLE_ROLES;
    }

    public static void validate(RoleCode roleCode) {
        if (!isProvisionable(roleCode)) {
            throw new IllegalArgumentException(
                "Role " + roleCode + " cannot be created through administrative provisioning"
            );
        }
    }
}
