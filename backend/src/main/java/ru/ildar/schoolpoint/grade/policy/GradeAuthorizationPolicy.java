package ru.ildar.schoolpoint.grade.policy;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.auth.model.CurrentUser;

/**
 * Pure predicate-based authorization rules for grade operations.
 *
 * <p><b>Responsibility:</b> Object-level checks only — determines if a user
 * can perform an operation on a specific grade/course/student.
 * Does NOT check RBAC permissions (those are handled by {@code @PreAuthorize}).
 *
 * <p>This policy answers questions like:
 * <ul>
 *   <li>Is this user the teacher of this course?</li>
 *   <li>Is this user the owner of this grade?</li>
 *   <li>Is this user a parent of this student?</li>
 * </ul>
 */
@Component
public class GradeAuthorizationPolicy {

    public boolean canCreateInCourse(CurrentUser user, Long courseTeacherId) {
        return courseTeacherId != null && courseTeacherId.equals(user.userId());
    }

    public boolean canModerate(CurrentUser user, Long courseTeacherId, boolean isParentOfStudent) {
        if (courseTeacherId != null && courseTeacherId.equals(user.userId())) {
            return true;
        }
        return isParentOfStudent;
    }

    public boolean canUpdate(CurrentUser user, Long courseTeacherId) {
        return courseTeacherId != null && courseTeacherId.equals(user.userId());
    }
}
