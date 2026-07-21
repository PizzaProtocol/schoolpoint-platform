package ru.ildar.schoolpoint.grade.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.authorization.exception.AccessDeniedException;
import ru.ildar.schoolpoint.grade.policy.GradeAuthorizationPolicy;

/**
 * Pure authorization checker for grade operations.
 *
 * <p><b>Responsibility:</b> Decides WHO can perform an action.
 * Delegates data loading to {@link GradeAuthorizationContextLoader}
 * and pure predicates to {@link GradeAuthorizationPolicy}.
 *
 * <p><b>Separation of Concerns:</b>
 * <ul>
 *   <li><b>AuthorizationChecker:</b> Orchestrates checks, throws exceptions</li>
 *   <li><b>ContextLoader:</b> Loads data needed for decisions</li>
 *   <li><b>Policy:</b> Pure predicate rules (no side effects)</li>
 *   <li><b>PermissionService:</b> Permission-level checks</li>
 * </ul>
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class GradeAuthorizationChecker {

    private final GradeAuthorizationPolicy authorizationPolicy;
    private final GradeAuthorizationContextLoader contextLoader;
    private final GradePermissionService permissionService;

    /**
     * Requires user to be able to create a grade in the specified course.
     * <p>
     * RBAC check ({@code STUDENT_GRADE_CREATE}) is handled by {@code @PreAuthorize}.
     * This method only checks object-level ownership. Users with moderation
     * privileges (approve/reject) bypass object checks.
     */
    public void requireCanCreateInCourse(CurrentUser user, Long courseTeacherId) {
        if (permissionService.hasModerationPrivilege()) {
            return;
        }
        if (!authorizationPolicy.canCreateInCourse(user, courseTeacherId)) {
            deny("Teachers can only create grades in their own courses");
        }
    }

    /**
     * Requires user to be able to moderate the specific grade.
     * <p>
     * RBAC check ({@code STUDENT_GRADE_APPROVE}/{@code STUDENT_GRADE_REJECT})
     * is handled by {@code @PreAuthorize}.
     * This method only checks object-level ownership. Users with moderation
     * privileges bypass object checks.
     *
     * <p><b>Note:</b> Currently {@code requireCanApprove} and {@code requireCanReject}
     * delegate to this method because approval and rejection share the same
     * authorization rules. If they diverge in the future, split this method
     * into separate {@code requireCanApprove} and {@code requireCanReject} logic.
     */
    public void requireCanModerate(CurrentUser user, Long gradeId) {
        if (permissionService.hasModerationPrivilege()) {
            return;
        }

        var context = contextLoader.load(gradeId);
        boolean isParentOfStudent = context.parentUserIds().contains(user.userId());

        if (!authorizationPolicy.canModerate(user, context.courseTeacherId(), isParentOfStudent)) {
            deny("User is not authorized to moderate this grade");
        }
    }

    /**
     * Requires user to be able to update the specific grade.
     * <p>
     * RBAC check ({@code STUDENT_GRADE_EDIT}) is handled by {@code @PreAuthorize}.
     * This method only checks object-level ownership. Users with moderation
     * privileges bypass object checks.
     */
    public void requireCanUpdate(CurrentUser user, Long gradeId) {
        if (permissionService.hasModerationPrivilege()) {
            return;
        }

        var context = contextLoader.load(gradeId);

        if (!authorizationPolicy.canUpdate(user, context.courseTeacherId())) {
            deny("User is not authorized to update this grade");
        }
    }

    /**
     * Delegates to {@link #requireCanModerate}.
     *
     * <p>Currently approval and rejection share the same authorization rules.
     * If they diverge in the future, implement separate logic here.
     */
    public void requireCanApprove(CurrentUser user, Long gradeId) {
        requireCanModerate(user, gradeId);
    }

    /**
     * Delegates to {@link #requireCanModerate}.
     *
     * <p>Currently approval and rejection share the same authorization rules.
     * If they diverge in the future, implement separate logic here.
     */
    public void requireCanReject(CurrentUser user, Long gradeId) {
        requireCanModerate(user, gradeId);
    }

    private static void deny(String message) {
        throw new AccessDeniedException(message);
    }

}
