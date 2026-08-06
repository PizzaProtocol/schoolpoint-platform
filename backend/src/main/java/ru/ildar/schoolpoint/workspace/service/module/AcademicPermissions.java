package ru.ildar.schoolpoint.workspace.service.module;

import java.util.Set;

/**
 * Permissions belonging to the ACADEMIC module.
 *
 * <p>Includes: Student grades, grade approval/rejection.
 */
public final class AcademicPermissions {

    private AcademicPermissions() {
    }

    public static final Set<String> ALL = Set.of(
        "STUDENT_GRADE_VIEW",
        "STUDENT_GRADE_CREATE",
        "STUDENT_GRADE_EDIT",
        "STUDENT_GRADE_APPROVE",
        "STUDENT_GRADE_REJECT"
    );
}
