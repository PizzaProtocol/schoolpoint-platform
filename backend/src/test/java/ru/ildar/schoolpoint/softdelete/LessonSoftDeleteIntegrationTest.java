package ru.ildar.schoolpoint.softdelete;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class LessonSoftDeleteIntegrationTest extends AbstractSoftDeleteIntegrationTest {

    @Test
    void softDeleteThenRecreate_shouldSucceed() {
        EducationFixture fix = createFullHierarchy();
        String code = uniqueCode();
        insertLesson(fix.topicId(), code);
        softDeleteByCode("lesson", code);
        assertThatCode(() -> insertLesson(fix.topicId(), code))
            .doesNotThrowAnyException();
    }

    @Test
    void createDuplicate_shouldThrow() {
        EducationFixture fix = createFullHierarchy();
        String code = uniqueCode();
        insertLesson(fix.topicId(), code);
        assertThatThrownBy(() -> insertLesson(fix.topicId(), code))
            .isInstanceOf(org.hibernate.exception.ConstraintViolationException.class);
    }

    @Test
    void softDeleteRecreateThenDuplicate_shouldThrow() {
        EducationFixture fix = createFullHierarchy();
        String code = uniqueCode();
        insertLesson(fix.topicId(), code);
        softDeleteByCode("lesson", code);

        assertThatCode(() -> insertLesson(fix.topicId(), code))
            .doesNotThrowAnyException();

        assertThatThrownBy(() -> insertLesson(fix.topicId(), code))
            .isInstanceOf(org.hibernate.exception.ConstraintViolationException.class);
    }
}
