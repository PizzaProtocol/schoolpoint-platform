package ru.ildar.schoolpoint.softdelete;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class TopicSoftDeleteIntegrationTest extends AbstractSoftDeleteIntegrationTest {

    @Test
    void softDeleteThenRecreate_shouldSucceed() {
        EducationFixture fix = createFullHierarchy();
        String code = uniqueCode();
        insertTopic(fix.curriculumId(), code);
        softDeleteByCode("topic", code);
        assertThatCode(() -> insertTopic(fix.curriculumId(), code))
            .doesNotThrowAnyException();
    }

    @Test
    void createDuplicate_shouldThrow() {
        EducationFixture fix = createFullHierarchy();
        String code = uniqueCode();
        insertTopic(fix.curriculumId(), code);
        assertThatThrownBy(() -> insertTopic(fix.curriculumId(), code))
            .isInstanceOf(org.hibernate.exception.ConstraintViolationException.class);
    }

    @Test
    void softDeleteRecreateThenDuplicate_shouldThrow() {
        EducationFixture fix = createFullHierarchy();
        String code = uniqueCode();
        insertTopic(fix.curriculumId(), code);
        softDeleteByCode("topic", code);

        assertThatCode(() -> insertTopic(fix.curriculumId(), code))
            .doesNotThrowAnyException();

        assertThatThrownBy(() -> insertTopic(fix.curriculumId(), code))
            .isInstanceOf(org.hibernate.exception.ConstraintViolationException.class);
    }
}
