package ru.ildar.schoolpoint.authorization.permission.service;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.workspace.model.Workspace;

import java.util.Collections;
import java.util.EnumMap;
import java.util.Map;
import java.util.Optional;

/**
 * Resolves the workspace permission code derived from the user's primary role.
 *
 * <p>Workspace permissions ({@code SYSTEM_WORKSPACE}, {@code ADMIN_WORKSPACE}, etc.)
 * are <b>derived</b> (computed) permissions. They are never stored in
 * {@code role_permissions} — they are automatically resolved from the user's
 * role at runtime.
 *
 * <p>The current RBAC model assumes exactly <b>one primary role per user</b>
 * ({@code UserEntity.role}). See {@link PermissionService} for details.
 *
 * <p>This is the <b>single source of truth</b> for the
 * {@link RoleCode} → workspace permission code mapping.
 */
@Component
public class WorkspacePermissionResolver {

    private static final Map<RoleCode, String> ROLE_TO_PERMISSION;

    static {
        EnumMap<RoleCode, String> map = new EnumMap<>(RoleCode.class);
        map.put(RoleCode.SYSTEM_ADMIN,      Workspace.SYSTEM.getPermissionCode());
        map.put(RoleCode.ADMINISTRATOR,     Workspace.ADMIN.getPermissionCode());
        map.put(RoleCode.CONTENT_MANAGER,   Workspace.CONTENT.getPermissionCode());
        map.put(RoleCode.TEACHER,           Workspace.TEACHER.getPermissionCode());
        map.put(RoleCode.STUDENT,           Workspace.STUDENT.getPermissionCode());
        map.put(RoleCode.PARENT,            Workspace.PARENT.getPermissionCode());
        ROLE_TO_PERMISSION = Collections.unmodifiableMap(map);
    }

    /**
     * Returns the workspace permission code derived from the user's primary role.
     *
     * @param user the target user; may be {@code null}
     * @return the workspace permission code, or empty if the user has no role
     */
    public Optional<String> resolve(UserEntity user) {
        if (user == null || user.getRole() == null) {
            return Optional.empty();
        }
        return resolve(user.getRole().getCode());
    }

    /**
     * Returns the workspace permission code for the given role code.
     *
     * @param roleCode the role code; may be {@code null}
     * @return the workspace permission code, or empty if the role is unknown
     */
    public Optional<String> resolve(RoleCode roleCode) {
        if (roleCode == null) {
            return Optional.empty();
        }
        return Optional.ofNullable(ROLE_TO_PERMISSION.get(roleCode));
    }
}
