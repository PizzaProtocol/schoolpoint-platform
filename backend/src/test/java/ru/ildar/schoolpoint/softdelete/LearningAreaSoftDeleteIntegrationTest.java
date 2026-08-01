package ru.ildar.schoolpoint.softdelete;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class LearningAreaSoftDeleteIntegrationTest extends AbstractSoftDeleteIntegrationTest {

    @Test
    void softDeleteThenRecreate_shouldSucceed() {
        String code = uniqueCode();
        insertLearningArea(code, "Test", uniqueSort());
        softDeleteByCode("learning_area", code);
        assertThatCode(() -> insertLearningArea(code, "Recreated", uniqueSort()))
            .doesNotThrowAnyException();
    }

    @Test
    void createDuplicate_shouldThrow() {
        String code = uniqueCode();
        insertLearningArea(code, "Test", uniqueSort());
        assertThatThrownBy(() -> insertLearningArea(code, "Duplicate", uniqueSort()))
            .isInstanceOf(org.hibernate.exception.ConstraintViolationException.class);
    }

    @Test
    void softDeleteRecreateThenDuplicate_shouldThrow() {
        String code = uniqueCode();
        insertLearningArea(code, "Original", uniqueSort());
        softDeleteByCode("learning_area", code);
        assertThatCode(() -> insertLearningArea(code, "Recreated", uniqueSort()))
            .doesNotThrowAnyException();
        assertThatThrownBy(() -> insertLearningArea(code, "Duplicate", uniqueSort()))
            .isInstanceOf(org.hibernate.exception.ConstraintViolationException.class);
    }
}
