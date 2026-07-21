package ru.ildar.schoolpoint.grade.policy;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.grade.dto.GradeAuthorizationContext;
import ru.ildar.schoolpoint.grade.model.GradePrincipal;
import ru.ildar.schoolpoint.grade.model.GradeRole;

/**
 * Pure visibility policy for grade operations.
 * 
 * <p><b>Responsibility:</b> Determines if a principal can view a specific grade.
 * 
 * <p><b>Architectural Style:</b> Pure predicate-based authorization rules.
 * This class answers "can X view Y?" questions without:
 * - Infrastructure dependencies
 * - Role resolution
 * - Exception throwing
 * - Side effects
 * 
 * <p><b>Infrastructure Independence:</b> This policy does not depend on Spring Security
 * or role providers. It receives pre-resolved role information via GradePrincipal.
 */
@Component
public class GradeVisibilityPolicy {

    /**
     * Pure predicate: checks if a principal can view a grade.
     * 
     * @param principal the principal attempting to view (contains pre-resolved role)
     * @param context the authorization context for the grade
     * @return true if the principal can view the grade, false otherwise
     */
    public boolean canView(GradePrincipal principal, GradeAuthorizationContext context) {
        if (context == null) {
            return false;
        }

        return switch (principal.role()) {
            case ADMIN -> true;
            case TEACHER -> principal.userId().equals(context.courseTeacherId());
            case STUDENT -> principal.userId().equals(context.studentUserId());
            case PARENT -> context.parentUserIds().contains(principal.userId());
        };
    }
}
