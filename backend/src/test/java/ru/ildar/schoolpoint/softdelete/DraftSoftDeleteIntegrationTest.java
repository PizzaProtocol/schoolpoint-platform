package ru.ildar.schoolpoint.softdelete;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class DraftSoftDeleteIntegrationTest extends AbstractSoftDeleteIntegrationTest {

    @Test
    void softDeleteThenRecreate_shouldSucceed() {
        long contentId = uniqueId();
        insertDraft("TYPE", contentId);
        softDraftDelete("TYPE", contentId);
        assertThatCode(() -> insertDraft("TYPE", contentId))
            .doesNotThrowAnyException();
    }

    @Test
    void createDuplicate_shouldThrow() {
        long contentId = uniqueId();
        insertDraft("TYPE", contentId);
        assertThatThrownBy(() -> insertDraft("TYPE", contentId))
            .isInstanceOf(org.hibernate.exception.ConstraintViolationException.class);
    }

    @Test
    void softDeleteRecreateThenDuplicate_shouldThrow() {
        long contentId = uniqueId();
        insertDraft("TYPE", contentId);
        softDraftDelete("TYPE", contentId);
        assertThatCode(() -> insertDraft("TYPE", contentId))
            .doesNotThrowAnyException();
        assertThatThrownBy(() -> insertDraft("TYPE", contentId))
            .isInstanceOf(org.hibernate.exception.ConstraintViolationException.class);
    }
}
