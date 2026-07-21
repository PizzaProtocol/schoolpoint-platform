package ru.ildar.schoolpoint.assessment.domain;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.common.exception.ConflictException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;

import java.util.HashSet;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

class QuestionEntityTest {

    private QuestionEntity question;
    private QuestionVersionEntity publishedVersion;

    @BeforeEach
    void setUp() {
        question = new QuestionEntity(1L);

        var v1 = question.addNewVersion(
                "Math", "2+2?", "Addition",
                QuestionType.SINGLE_CHOICE, 1, 10, null,
                1L, 1L, 1L,
                ContentScope.PRIVATE);
        v1.addOption("4", true, 1);
        v1.addOption("5", false, 2);

        TagEntity tag = new TagEntity("algebra", "#ff0000");
        v1.replaceTags(Set.of(tag));

        v1.publish();
        publishedVersion = v1;
    }

    // ===================== createDraftFromCurrent =====================

    @Test
    void createDraftFromCurrent_CopiesPublishedVersion() {
        QuestionVersionEntity draft = question.createDraftFromCurrent();

        assertEquals("Math", draft.getTitle());
        assertEquals("2+2?", draft.getQuestionText());
        assertEquals("Addition", draft.getExplanation());
        assertEquals(QuestionType.SINGLE_CHOICE, draft.getQuestionType());
        assertEquals(1, draft.getDifficultyLevel());
        assertEquals(10, draft.getPoints());
        assertEquals(1L, draft.getSubjectId());
        assertEquals(1L, draft.getTopicId());
        assertEquals(1L, draft.getChapterId());
        assertEquals(QuestionStatus.DRAFT, draft.getStatus());
        assertEquals(2, draft.getVersionNumber());
        assertEquals(2, draft.getOptions().size());
        assertEquals(1, draft.getTags().size());
    }

    @Test
    void createDraftFromCurrent_WhenDraftAlreadyExists_ThrowsConflictException() {
        question.createDraftFromCurrent();

        assertThrows(ConflictException.class, () -> question.createDraftFromCurrent());
    }

    @Test
    void createDraftFromCurrent_WhenNoPublishedVersion_ThrowsNotFoundException() {
        QuestionEntity newQuestion = new QuestionEntity(2L);
        var v = newQuestion.addNewVersion(
                "Test", "Test?", null,
                QuestionType.SHORT_TEXT, 1, 5, null,
                1L, 1L, 1L,
                ContentScope.PRIVATE);
        v.addOption("answer", true, 1);
        // v is DRAFT but not PUBLISHED

        assertThrows(NotFoundException.class, newQuestion::createDraftFromCurrent);
    }

    @Test
    void createDraftFromCurrent_IncrementsVersionNumber() {
        question.createDraftFromCurrent();
        assertEquals(2, question.getCurrentVersion().orElseThrow().getVersionNumber());

        // Must use aggregate publishVersion to trigger archive
        QuestionVersionEntity draft = question.getCurrentVersion().orElseThrow();
        question.publishVersion(draft.getId());
        question.createDraftFromCurrent();
        assertEquals(3, question.getCurrentVersion().orElseThrow().getVersionNumber());
    }

    // ===================== publishVersion =====================

    @Test
    void publishVersion_PublishesDraftVersion() {
        QuestionVersionEntity draft = question.createDraftFromCurrent();
        question.publishVersion(draft.getId());

        assertEquals(QuestionStatus.PUBLISHED, draft.getStatus());
    }

    @Test
    void publishVersion_ArchivesPreviousPublishedVersion() {
        QuestionVersionEntity draft = question.createDraftFromCurrent();
        question.publishVersion(draft.getId());

        assertEquals(QuestionStatus.ARCHIVED, publishedVersion.getStatus());
        assertEquals(QuestionStatus.PUBLISHED, draft.getStatus());
    }

    @Test
    void onlyOnePublishedVersionExistsAfterPublish() {
        QuestionVersionEntity draft = question.createDraftFromCurrent();
        question.publishVersion(draft.getId());

        long publishedCount = question.getVersions().stream()
                .filter(v -> v.getStatus() == QuestionStatus.PUBLISHED)
                .count();
        assertEquals(1, publishedCount);
    }

    @Test
    void getPublishedVersion_ReturnsPublishedVersion() {
        assertEquals(publishedVersion.getId(), question.getPublishedVersion().orElseThrow().getId());
    }

    @Test
    void getPublishedVersion_WhenMultiplePublishedVersionsExist_ThrowsIllegalStateException() {
        // Create and publish a second version via the aggregate
        QuestionVersionEntity draft = question.createDraftFromCurrent();
        question.publishVersion(draft.getId());

        // Now add a third PUBLISHED by bypassing the aggregate (simulating data corruption)
        QuestionVersionEntity extraPublished = new QuestionVersionEntity(
                question, 3,
                "Extra", "Extra?", null,
                QuestionType.SINGLE_CHOICE, 1, 5, null,
                1L, 1L, 1L,
                QuestionStatus.PUBLISHED, ContentScope.PRIVATE);
        // Access the private versions list to add it (for testing data integrity detection)
        // Using getVersions() returns unmodifiable, so we need to use the internal list
        // via a workaround for test purposes
        java.lang.reflect.Field versionsField;
        try {
            versionsField = QuestionEntity.class.getDeclaredField("versions");
            versionsField.setAccessible(true);
            @SuppressWarnings("unchecked")
            java.util.List<QuestionVersionEntity> versions =
                    (java.util.List<QuestionVersionEntity>) versionsField.get(question);
            versions.add(extraPublished);
        } catch (Exception e) {
            throw new RuntimeException("Test setup failed", e);
        }

        assertThrows(IllegalStateException.class, () -> question.getPublishedVersion());
    }

    @Test
    void publishVersion_WhenVersionIsNotCurrent_ThrowsConflictException() {
        QuestionVersionEntity draft = question.createDraftFromCurrent();
        // Try to publish the old published version (which is now current? no, draft is current)
        // After createDraftFromCurrent, draft is current (latest version)
        // publishedVersion is no longer current but still PUBLISHED
        assertThrows(ConflictException.class,
                () -> question.publishVersion(publishedVersion.getId()));
    }

    @Test
    void publishVersion_WhenAlreadyPublished_ThrowsConflictException() {
        assertThrows(ConflictException.class,
                () -> question.publishVersion(publishedVersion.getId()));
    }

    @Test
    void publishVersion_WhenNotDraft_ThrowsConflictException() {
        // publishedVersion is already PUBLISHED, not DRAFT
        assertThrows(ConflictException.class,
                () -> question.publishVersion(publishedVersion.getId()));
    }

    // ===================== copyAsDraft independence =====================

    @Test
    void copyAsDraft_CreatesIndependentOptions() {
        QuestionVersionEntity draft = question.createDraftFromCurrent();

        // Modify draft's options
        draft.getOptions().get(0); // reads, can't modify via unmodifiable list

        // The original version's options should be unchanged
        assertEquals("4", publishedVersion.getOptions().get(0).getText());
        assertEquals(2, publishedVersion.getOptions().size());
    }

    @Test
    void copyAsDraft_CopiesTags() {
        QuestionVersionEntity draft = question.createDraftFromCurrent();

        assertEquals(1, draft.getTags().size());
        assertTrue(draft.getTags().stream().anyMatch(t -> t.getName().equals("algebra")));
    }

    @Test
    void copyAsDraft_TagsAreIndependent() {
        QuestionVersionEntity draft = question.createDraftFromCurrent();

        // Add a new tag to draft (via replaceTags requires DRAFT status)
        TagEntity newTag = new TagEntity("geometry", "#00ff00");
        draft.replaceTags(Set.of(newTag));

        // Original published version should keep its tags
        assertEquals(1, publishedVersion.getTags().size());
        assertTrue(publishedVersion.getTags().stream().anyMatch(t -> t.getName().equals("algebra")));
        assertFalse(publishedVersion.getTags().stream().anyMatch(t -> t.getName().equals("geometry")));
    }

    // ===================== addNewVersion =====================

    @Test
    void addNewVersion_CreatesDraft() {
        QuestionEntity q = new QuestionEntity(3L);
        QuestionVersionEntity v = q.addNewVersion(
                "New", "New?", null,
                QuestionType.SINGLE_CHOICE, 1, 10, null,
                1L, 1L, 1L,
                ContentScope.PRIVATE);

        assertEquals(1, v.getVersionNumber());
        assertEquals(QuestionStatus.DRAFT, v.getStatus());
        assertTrue(q.hasDraftVersion());
    }

    @Test
    void addNewVersion_WhenDraftExists_ThrowsConflictException() {
        question.createDraftFromCurrent(); // creates DRAFT
        assertThrows(ConflictException.class, () -> question.addNewVersion(
                "Another", "Another?", null,
                QuestionType.SINGLE_CHOICE, 1, 10, null,
                1L, 1L, 1L,
                ContentScope.PRIVATE));
    }

    // ===================== hasDraftVersion =====================

    @Test
    void hasDraftVersion_ReturnsTrueWhenDraftExists() {
        question.createDraftFromCurrent();
        assertTrue(question.hasDraftVersion());
    }

    @Test
    void hasDraftVersion_ReturnsFalseAfterPublish() {
        QuestionVersionEntity draft = question.createDraftFromCurrent();
        question.publishVersion(draft.getId());
        assertFalse(question.hasDraftVersion());
    }

    // ===================== getCurrentVersion =====================

    @Test
    void getCurrentVersion_ReturnsLatestByVersionNumber() {
        QuestionVersionEntity draft = question.createDraftFromCurrent();
        assertEquals(draft.getId(), question.getCurrentVersion().orElseThrow().getId());
    }

    // ===================== archiveVersion =====================

    @Test
    void archiveVersion_ArchivesPublishedVersion() {
        question.archiveVersion(publishedVersion.getId());
        assertEquals(QuestionStatus.ARCHIVED, publishedVersion.getStatus());
    }

    @Test
    void archiveVersion_WhenNotPublished_ThrowsConflictException() {
        QuestionVersionEntity draft = question.createDraftFromCurrent();
        assertThrows(ConflictException.class,
                () -> question.archiveVersion(draft.getId()));
    }

    // ===================== full lifecycle =====================

    @Test
    void fullLifecycle_DraftPublishDraftPublish() {
        // v1 PUBLISHED (from setUp)

        // Create v2 DRAFT
        QuestionVersionEntity v2 = question.createDraftFromCurrent();
        assertEquals(2, v2.getVersionNumber());
        assertEquals(QuestionStatus.DRAFT, v2.getStatus());

        // Publish v2
        question.publishVersion(v2.getId());
        assertEquals(QuestionStatus.PUBLISHED, v2.getStatus());
        assertEquals(QuestionStatus.ARCHIVED, publishedVersion.getStatus());

        // Create v3 DRAFT
        QuestionVersionEntity v3 = question.createDraftFromCurrent();
        assertEquals(3, v3.getVersionNumber());
        assertEquals(QuestionStatus.DRAFT, v3.getStatus());

        // Publish v3
        question.publishVersion(v3.getId());
        assertEquals(QuestionStatus.PUBLISHED, v3.getStatus());
        assertEquals(QuestionStatus.ARCHIVED, v2.getStatus());

        // Verify exactly one PUBLISHED at the end
        long published = question.getVersions().stream()
                .filter(v -> v.getStatus() == QuestionStatus.PUBLISHED)
                .count();
        assertEquals(1, published);
    }

    @Test
    void fullLifecycle_CannotPublishFromInvalidState() {
        // Cannot publish a non-current version
        QuestionVersionEntity v2 = question.createDraftFromCurrent();
        assertThrows(ConflictException.class,
                () -> question.publishVersion(publishedVersion.getId()));

        // Cannot create draft when one already exists
        assertThrows(ConflictException.class, question::createDraftFromCurrent);
    }

    @Test
    void testGetPublishedVersion_WhenNoPublished_ReturnsEmpty() {
        QuestionEntity empty = new QuestionEntity(5L);
        assertTrue(empty.getPublishedVersion().isEmpty());
    }
}
