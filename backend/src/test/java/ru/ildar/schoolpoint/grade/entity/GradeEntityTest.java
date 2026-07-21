package ru.ildar.schoolpoint.grade.entity;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.BeforeEach;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.grade.entity.GradeStatus;
import ru.ildar.schoolpoint.grade.entity.GradeCategory;
import ru.ildar.schoolpoint.dictionary.gradevalue.entity.GradeValueEntity;
import ru.ildar.schoolpoint.user.entity.StudentProfile;
import ru.ildar.schoolpoint.user.entity.UserEntity;

import java.time.LocalDate;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/**
 * Unit tests for GradeEntity rich domain behavior.
 */
class GradeEntityTest {

    private GradeEntity grade;
    private CourseEntity course;
    private StudentProfile student;
    private UserEntity createdBy;
    private GradeValueEntity gradeValue;

    @BeforeEach
    void setUp() {
        course = mock(CourseEntity.class);
        student = mock(StudentProfile.class);
        createdBy = mock(UserEntity.class);
        gradeValue = mock(GradeValueEntity.class);

        // Mock createdBy as a student (no auto-approve roles)
        when(createdBy.getRole()).thenReturn(null);

        grade = GradeEntity.createPending(
            course, student, createdBy, gradeValue,
            LocalDate.now(), GradeCategory.CLASSWORK, "desc", "comment"
        );
    }

    // ========== APPROVE TRANSITION TESTS ==========

    @Test
    void approve_pending_success() {
        grade.approve();
        assertEquals(GradeStatus.APPROVED, grade.getStatus());
    }

    @Test
    void approve_fromApproved_throwsException() {
        grade.approve();
        assertThrows(BusinessException.class, grade::approve);
        assertEquals(GradeStatus.APPROVED, grade.getStatus());
    }

    @Test
    void approve_fromRejected_throwsException() {
        grade.reject();
        assertThrows(BusinessException.class, grade::approve);
        assertEquals(GradeStatus.REJECTED, grade.getStatus());
    }

    // ========== REJECT TRANSITION TESTS ==========

    @Test
    void reject_pending_success() {
        grade.reject();
        assertEquals(GradeStatus.REJECTED, grade.getStatus());
    }

    @Test
    void reject_fromRejected_throwsException() {
        grade.reject();
        assertThrows(BusinessException.class, grade::reject);
        assertEquals(GradeStatus.REJECTED, grade.getStatus());
    }

    @Test
    void reject_fromApproved_throwsException() {
        grade.approve();
        assertThrows(BusinessException.class, grade::reject);
        assertEquals(GradeStatus.APPROVED, grade.getStatus());
    }

    // ========== EDIT TESTS ==========

    @Test
    void changeGradeValue_pending_success() {
        GradeValueEntity newGradeValue = mock(GradeValueEntity.class);
        grade.changeGradeValue(newGradeValue);
        // Verify the change was applied by checking the new value is set
        assertEquals(newGradeValue, grade.getGradeValue());
    }

    @Test
    void changeGradeValue_approved_throwsException() {
        GradeValueEntity newGradeValue = mock(GradeValueEntity.class);
        grade.approve();
        assertThrows(BusinessException.class, () -> grade.changeGradeValue(newGradeValue));
        // Verify the original grade value is unchanged
        assertEquals(gradeValue, grade.getGradeValue());
    }

    @Test
    void changeComment_pending_success() {
        grade.changeComment("new comment");
        assertEquals("new comment", grade.getComment());
    }

    @Test
    void changeComment_rejected_throwsException() {
        grade.reject();
        assertThrows(BusinessException.class, () -> grade.changeComment("new comment"));
        // Verify the original comment is unchanged
        assertEquals("comment", grade.getComment());
    }

    @Test
    void changeLessonDate_pending_success() {
        LocalDate newDate = LocalDate.now().plusDays(1);
        grade.changeLessonDate(newDate);
        assertEquals(newDate, grade.getLessonDate());
    }

    @Test
    void changeLessonDate_approved_throwsException() {
        LocalDate newDate = LocalDate.now().plusDays(1);
        grade.approve();
        assertThrows(BusinessException.class, () -> grade.changeLessonDate(newDate));
        // Verify the original date is unchanged
        assertEquals(LocalDate.now(), grade.getLessonDate());
    }

    // ========== FACTORY METHOD TESTS ==========

    @Test
    void createPending_setsPendingStatus() {
        GradeEntity pendingGrade = GradeEntity.createPending(
            course, student, createdBy, gradeValue,
            LocalDate.now(), GradeCategory.CLASSWORK, "desc", "comment"
        );
        assertEquals(GradeStatus.PENDING, pendingGrade.getStatus());
    }

    @Test
    void createPending_withNullRequiredFields_throwsException() {
        assertThrows(IllegalArgumentException.class,
            () -> GradeEntity.createPending(null, student, createdBy, gradeValue,
                LocalDate.now(), GradeCategory.CLASSWORK, "desc", "comment"));

        assertThrows(IllegalArgumentException.class,
            () -> GradeEntity.createPending(course, null, createdBy, gradeValue,
                LocalDate.now(), GradeCategory.CLASSWORK, "desc", "comment"));

        assertThrows(IllegalArgumentException.class,
            () -> GradeEntity.createPending(course, student, null, gradeValue,
                LocalDate.now(), GradeCategory.CLASSWORK, "desc", "comment"));

        assertThrows(IllegalArgumentException.class,
            () -> GradeEntity.createPending(course, student, createdBy, null,
                LocalDate.now(), GradeCategory.CLASSWORK, "desc", "comment"));
    }
}
