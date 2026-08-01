package ru.ildar.schoolpoint.rolepermission;

import ru.ildar.schoolpoint.authorization.permission.dto.PermissionResponse;
import ru.ildar.schoolpoint.authorization.security.model.PermissionCode;
import ru.ildar.schoolpoint.rolepermission.dto.RolePermissionsResponse;
import ru.ildar.schoolpoint.rolepermission.dto.RolePermissionsSnapshotResponse;

import java.util.List;

/**
 * Test data factory for role-permission controller tests.
 *
 * <p>Provides readable factory methods so tests describe scenarios,
 * not object construction. Uses {@link PermissionCode} constants
 * for all code values.
 */
public final class RolePermissionFixtures {

    private RolePermissionFixtures() {
    }

    // ---- Permission entries ----

    public static PermissionResponse studentGradeCreate() {
        return new PermissionResponse(
                101L, PermissionCode.STUDENT_GRADE_CREATE,
                "Создание оценок обучающихся",
                "Создание новых оценок.",
                "Позволяет создавать оценки.",
                "ASSESSMENT", "ASSESSMENT",
                true, true, false, null);
    }

    public static PermissionResponse auditRead() {
        return new PermissionResponse(
                102L, PermissionCode.AUDIT_VIEW,
                "Просмотр журнала аудита",
                "Просмотр журнала.",
                "Позволяет просматривать журнал.",
                "AUDIT", "AUDIT",
                true, true, false, null);
    }

    // ---- GET response builder ----

    /**
     * Creates a GET response with the given assigned and available permissions.
     */
    public static RolePermissionsResponse rolePermissions(
            Long roleId, String roleCode,
            List<PermissionResponse> assigned,
            List<PermissionResponse> available) {
        return new RolePermissionsResponse(roleId, roleCode, null, null, assigned, available);
    }

    public static RolePermissionsResponse teacherPermissions() {
        return rolePermissions(4L, "TEACHER",
                List.of(studentGradeCreate()), List.of(auditRead()));
    }

    // ---- PUT response builder ----

    /**
     * Creates a PUT (snapshot) response with the given permissions.
     */
    public static RolePermissionsSnapshotResponse snapshot(
            Long roleId, String roleCode,
            List<PermissionResponse> permissions) {
        return new RolePermissionsSnapshotResponse(roleId, roleCode, null, null, permissions);
    }

    public static RolePermissionsSnapshotResponse teacherSnapshot() {
        return snapshot(4L, "TEACHER", List.of(studentGradeCreate()));
    }

    public static RolePermissionsSnapshotResponse emptySnapshot() {
        return snapshot(4L, "TEACHER", List.of());
    }
}
