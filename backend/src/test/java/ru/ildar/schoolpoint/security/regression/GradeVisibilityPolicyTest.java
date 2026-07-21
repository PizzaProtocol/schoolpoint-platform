package ru.ildar.schoolpoint.security.regression;

import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.authorization.exception.AccessDeniedException;
import ru.ildar.schoolpoint.grade.dto.GradeAuthorizationContext;
import ru.ildar.schoolpoint.grade.model.GradePrincipal;
import ru.ildar.schoolpoint.grade.model.GradeRole;
import ru.ildar.schoolpoint.grade.policy.GradeVisibilityPolicy;

import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

public class GradeVisibilityPolicyTest {

    private final GradeVisibilityPolicy gradeVisibilityPolicy = new GradeVisibilityPolicy();

    @Test
    public void admin_canViewAnyGrade() {
        GradePrincipal admin = new GradePrincipal(1L, GradeRole.ADMIN);
        GradeAuthorizationContext context = new GradeAuthorizationContext(1L, 2L, Set.of());

        assertTrue(gradeVisibilityPolicy.canView(admin, context));
    }

    @Test
    public void teacher_canViewOwnCourseGrade() {
        GradePrincipal teacher = new GradePrincipal(2L, GradeRole.TEACHER);
        GradeAuthorizationContext context = new GradeAuthorizationContext(1L, 2L, Set.of());

        assertTrue(gradeVisibilityPolicy.canView(teacher, context));
    }

    @Test
    public void teacher_cannotViewForeignCourseGrade() {
        GradePrincipal teacher = new GradePrincipal(2L, GradeRole.TEACHER);
        GradeAuthorizationContext context = new GradeAuthorizationContext(1L, 999L, Set.of());

        assertFalse(gradeVisibilityPolicy.canView(teacher, context));
    }

    @Test
    public void student_canViewOwnGrade() {
        GradePrincipal student = new GradePrincipal(1L, GradeRole.STUDENT);
        GradeAuthorizationContext context = new GradeAuthorizationContext(1L, 2L, Set.of());

        assertTrue(gradeVisibilityPolicy.canView(student, context));
    }

    @Test
    public void student_cannotViewForeignGrade() {
        GradePrincipal student = new GradePrincipal(1L, GradeRole.STUDENT);
        GradeAuthorizationContext context = new GradeAuthorizationContext(999L, 2L, Set.of());

        assertFalse(gradeVisibilityPolicy.canView(student, context));
    }

    @Test
    public void parent_canViewChildGrade() {
        GradePrincipal parent = new GradePrincipal(4L, GradeRole.PARENT);
        GradeAuthorizationContext context = new GradeAuthorizationContext(1L, 2L, Set.of(4L));

        assertTrue(gradeVisibilityPolicy.canView(parent, context));
    }

    @Test
    public void parent_cannotViewForeignChildGrade() {
        GradePrincipal parent = new GradePrincipal(4L, GradeRole.PARENT);
        GradeAuthorizationContext context = new GradeAuthorizationContext(1L, 2L, Set.of(999L));

        assertFalse(gradeVisibilityPolicy.canView(parent, context));
    }

    @Test
    public void parent_cannotViewGradeWhenNoParentLinked() {
        GradePrincipal parent = new GradePrincipal(4L, GradeRole.PARENT);
        GradeAuthorizationContext context = new GradeAuthorizationContext(1L, 2L, Set.of());

        assertFalse(gradeVisibilityPolicy.canView(parent, context));
    }

    @Test
    public void canView_nullContext_returnsFalse() {
        GradePrincipal admin = new GradePrincipal(1L, GradeRole.ADMIN);

        assertFalse(gradeVisibilityPolicy.canView(admin, null));
    }

    @Test
    public void context_nullStudentUserId_throwsException() {
        assertThrows(
                IllegalArgumentException.class,
                () -> new GradeAuthorizationContext(null, 2L, Set.of())
        );
    }

    @Test
    public void context_nullCourseTeacherId_throwsException() {
        assertThrows(
                IllegalArgumentException.class,
                () -> new GradeAuthorizationContext(1L, null, Set.of())
        );
    }
}