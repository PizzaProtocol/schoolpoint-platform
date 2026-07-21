package ru.ildar.schoolpoint.delegation.policy;

import ru.ildar.schoolpoint.authorization.security.entity.PermissionEntity;
import ru.ildar.schoolpoint.authorization.security.model.PermissionCategory;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.common.exception.BusinessException;

import java.util.EnumSet;
import java.util.Set;

/**
 * Centralized permission delegation policy for SchoolPoint.
 *
 * <p>This class is the single source of truth for what can and cannot be
 * delegated. Both {@code PermissionGrantService} and {@code DelegationRuleService}
 * must use these rules rather than duplicating them.
 *
 * <p>SYSTEM_ADMIN bypass:
 * SYSTEM_ADMIN does not participate in the delegation-rule model. Its
 * authorization is handled directly by the authorization layer and bypasses
 * delegation rule evaluation entirely (see PermissionGrantService).
 * Creating delegation rules for SYSTEM_ADMIN is an architectural error.
 */
public final class DelegationPolicy {

    private DelegationPolicy() {
    }

    private static final Set<String> PROTECTED_PERMISSIONS = Set.of(
        "ROLE_ASSIGN", "ROLE_PERMISSION_MANAGE",
        "PERMISSION_GRANT", "PERMISSION_REVOKE",
        "SYSTEM_HEALTH_VIEW"
    );

    private static final Set<PermissionCategory> ROLE_ONLY_CATEGORIES = EnumSet.of(
        PermissionCategory.SECURITY
    );

    /**
     * Returns true if the permission is in the protected set and can never
     * be delegated regardless of role or delegation rules.
     */
    public static boolean isProtectedPermission(String permissionCode) {
        return PROTECTED_PERMISSIONS.contains(permissionCode);
    }

    /**
     * Returns true if the permission belongs to a role-only category
     * (e.g. SECURITY) and cannot be delegated through the grant framework.
     */
    public static boolean isRoleOnlyCategory(PermissionCategory category) {
        return ROLE_ONLY_CATEGORIES.contains(category);
    }

    /**
     * Validates that a permission can be delegated. Throws BusinessException
     * with a descriptive message if validation fails.
     *
     * @param permission the permission to validate
     * @throws BusinessException if the permission cannot be delegated
     */
    public static void validateDelegablePermission(PermissionEntity permission) {
        if (!permission.isActive()) {
            throw new BusinessException("Cannot delegate an inactive permission");
        }
        if (isProtectedPermission(permission.getCode())) {
            throw new BusinessException("This permission cannot be delegated");
        }
        if (isRoleOnlyCategory(permission.getCategory())) {
            throw new BusinessException("Security permissions cannot be delegated");
        }
    }

    /**
     * Validates that delegation rules can be created for the given role.
     * SYSTEM_ADMIN bypasses delegation rules entirely.
     *
     * @param roleCode the role to validate
     * @throws BusinessException if the role cannot have delegation rules
     */
    public static void validateDelegableRole(RoleCode roleCode) {
        if (roleCode == RoleCode.SYSTEM_ADMIN) {
            throw new BusinessException(
                "Delegation rules cannot be created for SYSTEM_ADMIN. " +
                "SYSTEM_ADMIN authorization bypasses delegation rule evaluation.");
        }
    }
}
