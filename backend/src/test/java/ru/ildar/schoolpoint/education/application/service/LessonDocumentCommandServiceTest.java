package ru.ildar.schoolpoint.education.application.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.common.exception.OptimisticLockingConflictException;
import ru.ildar.schoolpoint.education.application.dto.LessonDocumentUpdateRequest;
import ru.ildar.schoolpoint.education.domain.document.BlockType;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.domain.model.LessonDocument;
import ru.ildar.schoolpoint.education.domain.model.LessonDocumentStatus;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("LessonDocumentCommandService: оптимистичная блокировка черновика")
class LessonDocumentCommandServiceTest {

    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final Long USER_ID = 1L;
    private static final Long LESSON_ID = 200L;

    @Mock
    private EducationLessonRepository lessonRepository;
    @Mock
    private LessonDocumentPersistenceService persistence;
    @Mock
    private LessonDocumentAssetValidationService assetValidationService;

    private LessonDocumentCommandService command;

    @BeforeEach
    void setUp() {
        command = new LessonDocumentCommandService(
                lessonRepository, persistence, new LessonDocumentValidationService(), assetValidationService);
    }

    @Test
    @DisplayName("Первый save создаёт черновик v1 (expectedDocumentVersion = null)")
    void createsFirstVersion() {
        Lesson lesson = mock(Lesson.class);
        when(lessonRepository.findByIdAndIsDeletedFalse(LESSON_ID)).thenReturn(Optional.of(lesson));
        when(persistence.findDraftForUpdate(LESSON_ID)).thenReturn(Optional.empty());
        when(persistence.save(any(LessonDocument.class))).thenAnswer(inv -> inv.getArgument(0));

        LessonDocument saved = command.saveDraft(LESSON_ID, updateRequest(null), USER_ID);

        assertThat(saved.getDocumentVersion()).isEqualTo(1);
        assertThat(saved.getSchemaVersion()).isEqualTo(1);
        assertThat(saved.getStatus()).isEqualTo(LessonDocumentStatus.DRAFT);

        ArgumentCaptor<LessonDocument> captor = ArgumentCaptor.forClass(LessonDocument.class);
        verify(persistence).save(captor.capture());
        assertThat(captor.getValue().getContent().path("blocks")).hasSize(1);
    }

    @Test
    @DisplayName("YouTube-URL нормализуется в videoId при сохранении")
    void youtubeNormalizedOnSave() {
        Lesson lesson = mock(Lesson.class);
        when(lessonRepository.findByIdAndIsDeletedFalse(LESSON_ID)).thenReturn(Optional.of(lesson));
        when(persistence.findDraftForUpdate(LESSON_ID)).thenReturn(Optional.empty());
        when(persistence.save(any(LessonDocument.class))).thenAnswer(inv -> inv.getArgument(0));

        LessonDocument saved = command.saveDraft(LESSON_ID, new LessonDocumentUpdateRequest(null, json("""
                {"schemaVersion": 1, "blocks": [{"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "YOUTUBE", "version": 1, "data": {
                  "url": "https://youtu.be/dQw4w9WgXcQ?t=1m30s",
                  "controls": false, "allowFullscreen": false,
                  "embeddable": false, "isPlaying": true}}]}
                """)), USER_ID);

        JsonNode data = saved.getContent().path("blocks").get(0).path("data");
        assertThat(data.path("videoId").asText()).isEqualTo("dQw4w9WgXcQ");
        assertThat(data.path("url").asText()).isEqualTo("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
        assertThat(data.path("title").asText()).isEqualTo("dQw4w9WgXcQ");
        assertThat(data.path("startTime").asInt()).isEqualTo(90);
        assertThat(data.has("startAt")).isFalse();
        assertThat(data.path("aspectRatio").asText()).isEqualTo("16:9");
        assertThat(data.path("width").asInt()).isEqualTo(640);
        assertThat(data.path("height").asInt()).isEqualTo(360);
        assertThat(data.path("controls").asBoolean()).isFalse();
        assertThat(data.path("allowFullscreen").asBoolean()).isFalse();
        assertThat(data.path("embeddable").asBoolean()).isFalse();
        assertThat(data.has("isPlaying")).isFalse();
    }

    @Test
    @DisplayName("YouTube: startTime приоритетнее startAt и таймкода URL при сохранении")
    void youtubeStartTimeWinsOverLegacyAndUrlOnSave() {
        Lesson lesson = mock(Lesson.class);
        when(lessonRepository.findByIdAndIsDeletedFalse(LESSON_ID)).thenReturn(Optional.of(lesson));
        when(persistence.findDraftForUpdate(LESSON_ID)).thenReturn(Optional.empty());
        when(persistence.save(any(LessonDocument.class))).thenAnswer(inv -> inv.getArgument(0));

        LessonDocument saved = command.saveDraft(LESSON_ID, new LessonDocumentUpdateRequest(null, json("""
                {"schemaVersion": 1, "blocks": [{"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "YOUTUBE", "version": 1, "data": {
                  "url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=90",
                  "startTime": 15, "startAt": 30}}]}
                """)), USER_ID);

        JsonNode data = saved.getContent().path("blocks").get(0).path("data");
        assertThat(data.path("startTime").asInt()).isEqualTo(15);
        assertThat(data.has("startAt")).isFalse();
    }

    @Test
    @DisplayName("YouTube: явный startTime=0 не заменяется legacy startAt=30 при сохранении")
    void youtubeExplicitZeroStartTimeWinsOverLegacyStartAtOnSave() {
        Lesson lesson = mock(Lesson.class);
        when(lessonRepository.findByIdAndIsDeletedFalse(LESSON_ID)).thenReturn(Optional.of(lesson));
        when(persistence.findDraftForUpdate(LESSON_ID)).thenReturn(Optional.empty());
        when(persistence.save(any(LessonDocument.class))).thenAnswer(inv -> inv.getArgument(0));

        LessonDocument saved = command.saveDraft(LESSON_ID, new LessonDocumentUpdateRequest(null, json("""
                {"schemaVersion": 1, "blocks": [{"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "YOUTUBE", "version": 1, "data": {
                  "url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=90",
                  "startTime": 0, "startAt": 30}}]}
                """)), USER_ID);

        JsonNode data = saved.getContent().path("blocks").get(0).path("data");
        assertThat(data.path("startTime").isNumber()).isTrue();
        assertThat(data.path("startTime").asInt()).isZero();
        assertThat(data.has("startAt")).isFalse();
    }

    @Test
    @DisplayName("Save с совпавшей expectedDocumentVersion инкрементирует версию")
    void updatesDraftOnMatchingVersion() {
        Lesson lesson = mock(Lesson.class);
        LessonDocument existing = document(lesson, 2, USER_ID);
        when(lessonRepository.findByIdAndIsDeletedFalse(LESSON_ID)).thenReturn(Optional.of(lesson));
        when(persistence.findDraftForUpdate(LESSON_ID)).thenReturn(Optional.of(existing));
        when(persistence.save(any(LessonDocument.class))).thenAnswer(inv -> inv.getArgument(0));

        LessonDocument saved = command.saveDraft(LESSON_ID, updateRequest(2), USER_ID);

        assertThat(saved.getDocumentVersion()).isEqualTo(3);
        assertThat(saved.getUpdatedBy()).isEqualTo(USER_ID);
    }

    @Test
    @DisplayName("Расхождение expectedDocumentVersion → 409 OptimisticLockingConflict")
    void versionMismatchThrowsConflict() {
        Lesson lesson = mock(Lesson.class);
        LessonDocument existing = document(lesson, 5, USER_ID);
        when(lessonRepository.findByIdAndIsDeletedFalse(LESSON_ID)).thenReturn(Optional.of(lesson));
        when(persistence.findDraftForUpdate(LESSON_ID)).thenReturn(Optional.of(existing));

        assertThatThrownBy(() -> command.saveDraft(LESSON_ID, updateRequest(3), USER_ID))
                .isInstanceOf(OptimisticLockingConflictException.class)
                .hasMessageContaining("5");
    }

    @Test
    @DisplayName("A/B: A сохраняет N→N+1, B с тем же expected N → 409 (нет silent overwrite)")
    void concurrentClientsNoSilentOverwrite() {
        Lesson lesson = mock(Lesson.class);
        LessonDocument existing = document(lesson, 1, USER_ID);
        when(lessonRepository.findByIdAndIsDeletedFalse(LESSON_ID)).thenReturn(Optional.of(lesson));

        // Client A: читает черновик v1, сохраняет с expected=1 → v2
        when(persistence.findDraftForUpdate(LESSON_ID)).thenReturn(Optional.of(existing));
        when(persistence.save(any(LessonDocument.class))).thenAnswer(inv -> inv.getArgument(0));
        LessonDocument afterA = command.saveDraft(LESSON_ID, updateRequest(1), USER_ID);
        assertThat(afterA.getDocumentVersion()).isEqualTo(2);

        // Client B: всё ещё держит v1 (expected=1), черновик уже v2 → 409
        assertThatThrownBy(() -> command.saveDraft(LESSON_ID, updateRequest(1), USER_ID))
                .isInstanceOf(OptimisticLockingConflictException.class)
                .hasMessageContaining("v2");
        verify(persistence, org.mockito.Mockito.times(1)).save(any(LessonDocument.class));
    }

    @Test
    @DisplayName("expectedDocumentVersion = null при существующем черновике → 409")
    void nullExpectedWithExistingDraftThrowsConflict() {
        Lesson lesson = mock(Lesson.class);
        LessonDocument existing = document(lesson, 1, USER_ID);
        when(lessonRepository.findByIdAndIsDeletedFalse(LESSON_ID)).thenReturn(Optional.of(lesson));
        when(persistence.findDraftForUpdate(LESSON_ID)).thenReturn(Optional.of(existing));

        assertThatThrownBy(() -> command.saveDraft(LESSON_ID, updateRequest(null), USER_ID))
                .isInstanceOf(OptimisticLockingConflictException.class);
    }

    @Test
    @DisplayName("ARCHIVED урок не редактируется")
    void archivedLessonRejected() {
        Lesson lesson = mock(Lesson.class);
        doThrow(new BusinessException("Cannot modify archived lesson")).when(lesson).ensureEditable();
        when(lessonRepository.findByIdAndIsDeletedFalse(LESSON_ID)).thenReturn(Optional.of(lesson));

        assertThatThrownBy(() -> command.saveDraft(LESSON_ID, updateRequest(null), USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("archived");
    }

    @Test
    @DisplayName("Несуществующий урок → NotFoundException")
    void lessonNotFound() {
        when(lessonRepository.findByIdAndIsDeletedFalse(LESSON_ID)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> command.saveDraft(LESSON_ID, updateRequest(null), USER_ID))
                .isInstanceOf(NotFoundException.class);
    }

    @Test
    @DisplayName("IMAGE-блок: assetId отправляется на typed validation как IMAGE-ссылка")
    void imageAssetIdCheckedByAssetValidation() {
        String assetUuid = "11111111-1111-1111-1111-111111111111";
        Lesson lesson = mock(Lesson.class);
        when(lessonRepository.findByIdAndIsDeletedFalse(LESSON_ID)).thenReturn(Optional.of(lesson));
        when(persistence.findDraftForUpdate(LESSON_ID)).thenReturn(Optional.empty());
        when(persistence.save(any(LessonDocument.class))).thenAnswer(inv -> inv.getArgument(0));

        command.saveDraft(LESSON_ID, new LessonDocumentUpdateRequest(null, json("""
                {"schemaVersion": 1, "blocks": [{"id": "22222222-2222-2222-2222-222222222222", "type": "IMAGE", "version": 1, "data": {
                  "assetId": "%s", "alt": "pic", "caption": ""}}]}
                """.formatted(assetUuid))), USER_ID);

        org.mockito.Mockito.verify(assetValidationService)
                .validateReferences(org.mockito.ArgumentMatchers.eq(LESSON_ID),
                        org.mockito.ArgumentMatchers.argThat(references -> references.size() == 1
                                && references.get(0).blockType() == BlockType.IMAGE
                                && references.get(0).storageKey().equals(assetUuid)));
    }

    @Test
    @DisplayName("PDF-блок: assetId отправляется на typed validation как PDF-ссылка")
    void pdfAssetIdCheckedByAssetValidation() {
        String assetUuid = "11111111-1111-1111-1111-111111111111";
        Lesson lesson = mock(Lesson.class);
        when(lessonRepository.findByIdAndIsDeletedFalse(LESSON_ID)).thenReturn(Optional.of(lesson));
        when(persistence.findDraftForUpdate(LESSON_ID)).thenReturn(Optional.empty());
        when(persistence.save(any(LessonDocument.class))).thenAnswer(inv -> inv.getArgument(0));

        command.saveDraft(LESSON_ID, new LessonDocumentUpdateRequest(null, json("""
                {"schemaVersion": 1, "blocks": [{"id": "22222222-2222-2222-2222-222222222222", "type": "PDF", "version": 1, "data": {
                  "assetId": "%s", "title": "lecture.pdf", "fields": [], "annotations": []}}]}
                """.formatted(assetUuid))), USER_ID);

        org.mockito.Mockito.verify(assetValidationService)
                .validateReferences(org.mockito.ArgumentMatchers.eq(LESSON_ID),
                        org.mockito.ArgumentMatchers.argThat(references -> references.size() == 1
                                && references.get(0).blockType() == BlockType.PDF
                                && references.get(0).storageKey().equals(assetUuid)));
    }

    @Test
    @DisplayName("Ссылка на asset другого урока → BusinessException (cross-lesson rejected)")
    void foreignAssetRejected() {
        Lesson lesson = mock(Lesson.class);
        when(lessonRepository.findByIdAndIsDeletedFalse(LESSON_ID)).thenReturn(Optional.of(lesson));
        doThrow(new BusinessException("Document references asset not owned by lesson"))
                .when(assetValidationService)
                .validateReferences(org.mockito.ArgumentMatchers.eq(LESSON_ID),
                        org.mockito.ArgumentMatchers.anyList());

        assertThatThrownBy(() -> command.saveDraft(LESSON_ID, new LessonDocumentUpdateRequest(null, json("""
                {"schemaVersion": 1, "blocks": [{"id": "33333333-3333-3333-3333-333333333333", "type": "IMAGE", "version": 1, "data": {
                  "assetId": "99999999-9999-9999-9999-999999999999", "alt": "pic", "caption": ""}}]}
                """)), USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("not owned");
        verify(persistence, org.mockito.Mockito.never()).save(any(LessonDocument.class));
    }

    private static LessonDocumentUpdateRequest updateRequest(Integer expectedVersion) {
        return new LessonDocumentUpdateRequest(expectedVersion, json("""
                {"schemaVersion": 1, "blocks": [{"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "TEXT", "version": 1, "data": {
                  "children": [{"type": "text", "text": "Контент"}]}}]}
                """));
    }

    private static LessonDocument document(Lesson lesson, int documentVersion, Long userId) {
        return new LessonDocument(lesson, documentVersion, 1, LessonDocumentStatus.DRAFT, json("""
                {"schemaVersion": 1, "blocks": []}
                """), userId);
    }

    private static JsonNode json(String raw) {
        try {
            return MAPPER.readTree(raw);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
