package ru.ildar.schoolpoint.softdelete;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class CurriculumSoftDeleteIntegrationTest extends AbstractSoftDeleteIntegrationTest {

    @Test
    void softDeleteThenRecreate_shouldSucceed() {
        EducationFixture fix = createFullHierarchy();
        int sort = uniqueSort();
        insertCurriculum(fix.programGradeSubjectId(), "CR " + uniqueCode(), sort);
        softDeleteCurriculum(fix.programGradeSubjectId(), sort);
        assertThatCode(() -> insertCurriculum(fix.programGradeSubjectId(), "CR " + uniqueCode(), sort))
            .doesNotThrowAnyException();
    }

    @Test
    void createDuplicate_shouldThrow() {
        EducationFixture fix = createFullHierarchy();
        int sort = uniqueSort();
        insertCurriculum(fix.programGradeSubjectId(), "CR " + uniqueCode(), sort);
        assertThatThrownBy(() -> insertCurriculum(fix.programGradeSubjectId(), "CR " + uniqueCode(), sort))
            .isInstanceOf(org.hibernate.exception.ConstraintViolationException.class);
    }

    @Test
    void softDeleteRecreateThenDuplicate_shouldThrow() {
        EducationFixture fix = createFullHierarchy();
        int sort = uniqueSort();
        insertCurriculum(fix.programGradeSubjectId(), "CR " + uniqueCode(), sort);
        softDeleteCurriculum(fix.programGradeSubjectId(), sort);

        assertThatCode(() -> insertCurriculum(fix.programGradeSubjectId(), "CR " + uniqueCode(), sort))
            .doesNotThrowAnyException();

        assertThatThrownBy(() -> insertCurriculum(fix.programGradeSubjectId(), "CR " + uniqueCode(), sort))
            .isInstanceOf(org.hibernate.exception.ConstraintViolationException.class);
    }
}
