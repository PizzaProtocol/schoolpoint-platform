package ru.ildar.schoolpoint.education.domain.model;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import ru.ildar.schoolpoint.common.exception.BusinessException;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@DisplayName("Lesson lifecycle: publish / unpublish / archive / restore")
class LessonLifecycleTest {

    private static final Long USER_ID = 7L;

    private Lesson lesson() {
        return new Lesson(null, "L1", "Lesson", null, 30, 1, USER_ID);
    }

    @Test
    @DisplayName("publish устанавливает publishedVersion, snapshotId и статус PUBLISHED")
    void publishSetsState() {
        Lesson lesson = lesson();
        UUID snapshot = UUID.randomUUID();

        lesson.publish(3, snapshot, USER_ID);

        assertThat(lesson.getStatus()).isEqualTo(LessonStatus.PUBLISHED);
        assertThat(lesson.getPublishedVersion()).isEqualTo(3);
        assertThat(lesson.getSnapshotId()).isEqualTo(snapshot);
        assertThat(lesson.getUpdatedBy()).isEqualTo(USER_ID);
    }

    @Test
    @DisplayName("unpublish очищает published_version и snapshot_id, статус → DRAFT")
    void unpublishClearsPointers() {
        Lesson lesson = lesson();
        lesson.publish(2, UUID.randomUUID(), USER_ID);

        lesson.unpublish(USER_ID);

        assertThat(lesson.getStatus()).isEqualTo(LessonStatus.DRAFT);
        assertThat(lesson.getPublishedVersion()).isNull();
        assertThat(lesson.getSnapshotId()).isNull();
    }

    @Test
    @DisplayName("archive сохраняет published_version (archive invariant)")
    void archivePreservesPublishedVersion() {
        Lesson lesson = lesson();
        lesson.publish(5, UUID.randomUUID(), USER_ID);

        lesson.archive(USER_ID);

        assertThat(lesson.getStatus()).isEqualTo(LessonStatus.ARCHIVED);
        assertThat(lesson.getPublishedVersion()).isEqualTo(5);
        assertThat(lesson.getSnapshotId()).isNotNull();
    }

    @Test
    @DisplayName("archive из DRAFT → BusinessException")
    void archiveDraftRejected() {
        assertThatThrownBy(() -> lesson().archive(USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("Only published lesson can be archived");
    }

    @Test
    @DisplayName("restore с published_version → PUBLISHED")
    void restoreWithSnapshotReturnsToPublished() {
        Lesson lesson = lesson();
        lesson.publish(4, UUID.randomUUID(), USER_ID);
        lesson.archive(USER_ID);

        lesson.restore(USER_ID);

        assertThat(lesson.getStatus()).isEqualTo(LessonStatus.PUBLISHED);
        assertThat(lesson.getPublishedVersion()).isEqualTo(4);
    }

    @Test
    @DisplayName("restore без published_version → DRAFT")
    void restoreWithoutSnapshotReturnsToDraft() {
        Lesson lesson = lesson();
        lesson.publish(1, UUID.randomUUID(), USER_ID);
        lesson.unpublish(USER_ID);
        lesson.publish(2, UUID.randomUUID(), USER_ID);
        lesson.archive(USER_ID);
        // симулируем стёртый published_version в архивном состоянии (ручная коррекция БД)
        ReflectionTestUtils.setField(lesson, "publishedVersion", null);
        ReflectionTestUtils.setField(lesson, "snapshotId", null);

        lesson.restore(USER_ID);

        assertThat(lesson.getStatus()).isEqualTo(LessonStatus.DRAFT);
        assertThat(lesson.getPublishedVersion()).isNull();
    }

    @Test
    @DisplayName("restore из PUBLISHED → BusinessException")
    void restoreFromPublishedRejected() {
        Lesson lesson = lesson();
        lesson.publish(1, UUID.randomUUID(), USER_ID);

        assertThatThrownBy(() -> lesson.restore(USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("Only archived lesson can be restored");
    }

    @Test
    @DisplayName("ARCHIVED блокирует редактирование (ensureEditable)")
    void archivedBlocksMutations() {
        Lesson lesson = lesson();
        lesson.publish(1, UUID.randomUUID(), USER_ID);
        lesson.archive(USER_ID);

        assertThatThrownBy(lesson::ensureEditable)
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("Cannot modify archived lesson");
        assertThatThrownBy(() -> lesson.update("t", "d", 10, 1, USER_ID))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> lesson.publish(2, UUID.randomUUID(), USER_ID))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> lesson.unpublish(USER_ID))
                .isInstanceOf(BusinessException.class);
    }
}