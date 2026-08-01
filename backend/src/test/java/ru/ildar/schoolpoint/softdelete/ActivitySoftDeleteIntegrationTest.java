package ru.ildar.schoolpoint.softdelete;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ActivitySoftDeleteIntegrationTest extends AbstractSoftDeleteIntegrationTest {

    @Test
    void softDeleteThenRecreate_shouldSucceed() {
        EducationFixture fix = createFullHierarchy();
        String code = uniqueCode();
        insertActivity(fix.lessonId(), code);
        softDeleteByCode("activity", code);
        assertThatCode(() -> insertActivity(fix.lessonId(), code))
            .doesNotThrowAnyException();
    }

    @Test
    void createDuplicate_shouldThrow() {
        EducationFixture fix = createFullHierarchy();
        String code = uniqueCode();
        insertActivity(fix.lessonId(), code);
        assertThatThrownBy(() -> insertActivity(fix.lessonId(), code))
            .isInstanceOf(org.hibernate.exception.ConstraintViolationException.class);
    }

    @Test
    void softDeleteRecreateThenDuplicate_shouldThrow() {
        EducationFixture fix = createFullHierarchy();
        String code = uniqueCode();
        insertActivity(fix.lessonId(), code);
        softDeleteByCode("activity", code);

        assertThatCode(() -> insertActivity(fix.lessonId(), code))
            .doesNotThrowAnyException();

        assertThatThrownBy(() -> insertActivity(fix.lessonId(), code))
            .isInstanceOf(org.hibernate.exception.ConstraintViolationException.class);
    }
}
