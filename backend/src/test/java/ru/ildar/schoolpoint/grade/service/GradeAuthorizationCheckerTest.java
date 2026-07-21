package ru.ildar.schoolpoint.grade.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mock;
import org.mockito.MockitoAnnotations;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.authorization.exception.AccessDeniedException;
import ru.ildar.schoolpoint.grade.policy.GradeAuthorizationPolicy;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class GradeAuthorizationCheckerTest {

    @Mock private GradeAuthorizationPolicy authorizationPolicy;
    @Mock private GradeAuthorizationContextLoader contextLoader;
    @Mock private GradePermissionService permissionService;

    private GradeAuthorizationChecker gradeAuthorizationChecker;

    private static final Long TEACHER_ID = 1L;
    private static final Long COURSE_TEACHER_ID = 1L;
    private static final Long ADMIN_ID = 4L;
    private static final Long GRADE_ID = 100L;

    private CurrentUser teacher;
    private CurrentUser admin;

    @BeforeEach
    void setUp() {
        MockitoAnnotations.openMocks(this);
        gradeAuthorizationChecker = new GradeAuthorizationChecker(
                authorizationPolicy, contextLoader, permissionService);
        teacher = new CurrentUser(TEACHER_ID, "teacher", false);
        admin = new CurrentUser(ADMIN_ID, "admin", false);
    }

    // ========== requireCanCreateInCourse ==========

    @Test
    void requireCanCreateInCourse_teacherInOwnCourse_success() {
        when(authorizationPolicy.canCreateInCourse(teacher, COURSE_TEACHER_ID)).thenReturn(true);
        assertDoesNotThrow(() -> gradeAuthorizationChecker.requireCanCreateInCourse(teacher, COURSE_TEACHER_ID));
    }

    @Test
    void requireCanCreateInCourse_teacherNotInCourse_throws() {
        when(authorizationPolicy.canCreateInCourse(teacher, 99L)).thenReturn(false);
        assertThrows(AccessDeniedException.class,
                () -> gradeAuthorizationChecker.requireCanCreateInCourse(teacher, 99L));
    }

    @Test
    void requireCanCreateInCourse_adminBypasses() {
        when(permissionService.hasModerationPrivilege()).thenReturn(true);
        assertDoesNotThrow(() -> gradeAuthorizationChecker.requireCanCreateInCourse(admin, 99L));
        verify(authorizationPolicy, never()).canCreateInCourse(any(), any());
    }

    // ========== requireCanModerate / requireCanApprove / requireCanReject ==========

    @Test
    void requireCanModerate_adminBypasses() {
        when(permissionService.hasModerationPrivilege()).thenReturn(true);
        assertDoesNotThrow(() -> gradeAuthorizationChecker.requireCanModerate(admin, GRADE_ID));
        verify(authorizationPolicy, never()).canModerate(any(), any(), anyBoolean());
    }

    @Test
    void requireCanUpdate_adminBypasses() {
        when(permissionService.hasModerationPrivilege()).thenReturn(true);
        assertDoesNotThrow(() -> gradeAuthorizationChecker.requireCanUpdate(admin, GRADE_ID));
        verify(authorizationPolicy, never()).canUpdate(any(), any());
    }

    private CurrentUser user(Long id) {
        return new CurrentUser(id, "test", false);
    }
}
