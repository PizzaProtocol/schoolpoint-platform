package ru.ildar.schoolpoint.softdelete;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class SubjectTypeSoftDeleteIntegrationTest extends AbstractSoftDeleteIntegrationTest {

    @Test
    void softDeleteThenRecreate_shouldSucceed() {
        String code = uniqueCode();
        insertSubjectType(code, "Test", uniqueSort());
        softDeleteByCode("subject_type", code);
        assertThatCode(() -> insertSubjectType(code, "Recreated", uniqueSort()))
            .doesNotThrowAnyException();
    }

    @Test
    void createDuplicate_shouldThrow() {
        String code = uniqueCode();
        insertSubjectType(code, "Test", uniqueSort());
        assertThatThrownBy(() -> insertSubjectType(code, "Duplicate", uniqueSort()))
            .isInstanceOf(org.hibernate.exception.ConstraintViolationException.class);
    }

    @Test
    void softDeleteRecreateThenDuplicate_shouldThrow() {
        String code = uniqueCode();
        insertSubjectType(code, "Original", uniqueSort());
        softDeleteByCode("subject_type", code);
        assertThatCode(() -> insertSubjectType(code, "Recreated", uniqueSort()))
            .doesNotThrowAnyException();
        assertThatThrownBy(() -> insertSubjectType(code, "Duplicate", uniqueSort()))
            .isInstanceOf(org.hibernate.exception.ConstraintViolationException.class);
    }
}
