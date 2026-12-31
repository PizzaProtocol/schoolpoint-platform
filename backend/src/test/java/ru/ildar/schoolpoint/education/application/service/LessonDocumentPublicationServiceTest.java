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
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.domain.model.LessonDocument;
import ru.ildar.schoolpoint.education.domain.model.LessonDocumentStatus;
import ru.ildar.schoolpoint.education.domain.model.LessonStatus;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("LessonDocumentPublicationService: publish/unpublish и immutable снапшоты")
class LessonDocumentPublicationServiceTest {

    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final Long LESSON_ID = 200L;
    private static final Long USER_ID = 1L;

    @Mock
    private EducationLessonRepository lessonRepository;
    @Mock
    private LessonDocumentPersistenceService persistence;
    @Mock
    private LessonDocumentAssetValidationService assetValidationService;

    private LessonDocumentPublicationService service;

    @BeforeEach
    void setUp() {
        service = new LessonDocumentPublicationService(
                lessonRepository, persistence, new LessonDocumentValidationService(), assetValidationService);
    }

    private void mockDraft(Lesson lesson, LessonDocument draft) {
        when(lessonRepository.findByIdForUpdate(LESSON_ID)).thenReturn(Optional.of(lesson));
        when(persistence.requireActiveDraft(LESSON_ID)).thenReturn(draft);
        org.mockito.Mockito.lenient().when(persistence.save(any(LessonDocument.class)))
                .thenAnswer(inv -> inv.getArgument(0));
        org.mockito.Mockito.lenient().when(lessonRepository.save(any(Lesson.class)))
                .thenAnswer(inv -> inv.getArgument(0));
    }

    @Test
    @DisplayName("Пустой черновик → publish отклонён")
    void emptyDraftCannotBePublished() {
        Lesson lesson = new Lesson(null, "L1", 1, USER_ID);
        LessonDocument draft = document(lesson, 1, content("{\"schemaVersion\":1,\"blocks\":[]}"));
        mockDraft(lesson, draft);

        assertThatThrownBy(() -> service.publish(LESSON_ID, USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("at least one meaningful block");
        verify(persistence, never()).save(any(LessonDocument.class));
    }

    @Test
    @DisplayName("Содержательный черновик → publish создаёт immutable PUBLISHED снапшот")
    void meaningfulDraftPublishesSnapshot() {
        Lesson lesson = new Lesson(null, "L1", 1, USER_ID);
        JsonNode content = content("""
                {"schemaVersion":1,"blocks":[{"id":"a1b2c3d4-1111-2222-3333-444455556666",
                  "type":"TEXT","version":1,"data":{"children":[{"type":"text","text":"Привет"}]}}]}""");
        LessonDocument draft = document(lesson, 1, content);
        mockDraft(lesson, draft);

        Lesson published = service.publish(LESSON_ID, USER_ID);

        assertThat(published.getStatus()).isEqualTo(LessonStatus.PUBLISHED);
        assertThat(published.getPublishedVersion()).isEqualTo(1);
        assertThat(published.getSnapshotId()).isNotNull();

        ArgumentCaptor<LessonDocument> captor = ArgumentCaptor.forClass(LessonDocument.class);
        verify(persistence).save(captor.capture());
        LessonDocument snapshot = captor.getValue();
        assertThat(snapshot.getStatus()).isEqualTo(LessonDocumentStatus.PUBLISHED);
        assertThat(snapshot.getDocumentVersion()).isEqualTo(1);
        assertThat(snapshot.getContent()).isNotSameAs(draft.getContent());
        assertThat(snapshot.getContent()).isEqualTo(draft.getContent());
    }

    @Test
    @DisplayName("Повторный publish без изменений → отклонён (no-op guard)")
    void republishWithoutChangesRejected() {
        Lesson lesson = new Lesson(null, "L1", 1, USER_ID);
        LessonDocument draft = document(lesson, 1, content("""
                {"schemaVersion":1,"blocks":[{"id":"a1b2c3d4-1111-2222-3333-444455556666",
                  "type":"TEXT","version":1,"data":{"children":[{"type":"text","text":"Привет"}]}}]}"""));
        lesson.publish(1, java.util.UUID.randomUUID(), USER_ID);
        mockDraft(lesson, draft);

        assertThatThrownBy(() -> service.publish(LESSON_ID, USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("No changes to publish");
        verify(persistence, never()).save(any(LessonDocument.class));
    }

    @Test
    @DisplayName("Новая версия черновика → второй снапшот v2")
    void newDraftVersionCreatesNextSnapshot() {
        Lesson lesson = new Lesson(null, "L1", 1, USER_ID);
        lesson.publish(1, java.util.UUID.randomUUID(), USER_ID);
        LessonDocument draftV2 = document(lesson, 2, content("""
                {"schemaVersion":1,"blocks":[{"id":"a1b2c3d4-1111-2222-3333-444455556666",
                  "type":"TEXT","version":1,"data":{"children":[{"type":"text","text":"Вторая версия"}]}}]}"""));
        mockDraft(lesson, draftV2);

        Lesson published = service.publish(LESSON_ID, USER_ID);

        assertThat(published.getPublishedVersion()).isEqualTo(2);
        ArgumentCaptor<LessonDocument> captor = ArgumentCaptor.forClass(LessonDocument.class);
        verify(persistence).save(captor.capture());
        assertThat(captor.getValue().getDocumentVersion()).isEqualTo(2);
    }

    @Test
    @DisplayName("Публикация со ссылкой на чужой asset → BusinessException")
    void foreignAssetBlockedOnPublish() {
        Lesson lesson = new Lesson(null, "L1", 1, USER_ID);
        LessonDocument draft = document(lesson, 1, content("""
                {"schemaVersion":1,"blocks":[{"id":"33333333-3333-3333-3333-333333333333","type":"IMAGE","version":1,"data":{
                  "assetId":"99999999-9999-9999-9999-999999999999","alt":"pic","caption":""}}]}"""));
        mockDraft(lesson, draft);
        org.mockito.Mockito.doThrow(new BusinessException("Document references asset not owned by lesson"))
                .when(assetValidationService)
                .validateReferences(org.mockito.ArgumentMatchers.eq(LESSON_ID),
                        org.mockito.ArgumentMatchers.anyList());

        assertThatThrownBy(() -> service.publish(LESSON_ID, USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("not owned");
        verify(persistence, never()).save(any(LessonDocument.class));
    }

    @Test
    @DisplayName("ARCHIVED урок → publish отклонён")
    void archivedLessonCannotBePublished() {
        Lesson lesson = new Lesson(null, "L1", 1, USER_ID);
        lesson.publish(1, java.util.UUID.randomUUID(), USER_ID);
        lesson.archive(USER_ID);
        when(lessonRepository.findByIdForUpdate(LESSON_ID)).thenReturn(Optional.of(lesson));

        assertThatThrownBy(() -> service.publish(LESSON_ID, USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("archived");
    }

    @Test
    @DisplayName("Отсутствующий черновик → NotFoundException")
    void missingDraftRejected() {
        Lesson lesson = new Lesson(null, "L1", 1, USER_ID);
        when(lessonRepository.findByIdForUpdate(LESSON_ID)).thenReturn(Optional.of(lesson));
        when(persistence.requireActiveDraft(LESSON_ID)).thenThrow(new NotFoundException("draft"));

        assertThatThrownBy(() -> service.publish(LESSON_ID, USER_ID))
                .isInstanceOf(NotFoundException.class);
    }

    @Test
    @DisplayName("unpublish: очищает только указатели урока, снапшот не трогает")
    void unpublishClearsPointersOnly() {
        Lesson lesson = new Lesson(null, "L1", 1, USER_ID);
        lesson.publish(3, java.util.UUID.randomUUID(), USER_ID);
        when(lessonRepository.findByIdForUpdate(LESSON_ID)).thenReturn(Optional.of(lesson));
        when(lessonRepository.save(any(Lesson.class))).thenAnswer(inv -> inv.getArgument(0));

        Lesson result = service.unpublish(LESSON_ID, USER_ID);

        assertThat(result.getStatus()).isEqualTo(LessonStatus.DRAFT);
        assertThat(result.getPublishedVersion()).isNull();
        assertThat(result.getSnapshotId()).isNull();
        verify(persistence, never()).save(any(LessonDocument.class));
        verify(persistence, never()).requireActiveDraft(LESSON_ID);
    }

    @Test
    @DisplayName("YouTube embeddable=false → публикация успешна, но возвращает warning")
    void nonEmbeddableYoutubePublishesWithWarning() {
        Lesson lesson = new Lesson(null, "L1", 1, USER_ID);
        JsonNode content = content("""
                {"schemaVersion":1,"blocks":[{
                  "id":"a1b2c3d4-1111-2222-3333-444455556666",
                  "type":"YOUTUBE","version":1,"data":{
                    "url":"https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                    "videoId":"dQw4w9WgXcQ","title":"Видео","startTime":42,
                    "aspectRatio":"16:9","width":640,"height":360,
                    "controls":true,"allowFullscreen":true,"embeddable":false,
                    "isPlaying":true}
                }]}
                """);
        LessonDocument draft = document(lesson, 1, content);
        mockDraft(lesson, draft);

        LessonDocumentPublicationService.PublicationOutcome outcome =
                service.publishWithWarnings(LESSON_ID, USER_ID);

        assertThat(outcome.lesson().getStatus()).isEqualTo(LessonStatus.PUBLISHED);
        assertThat(outcome.warnings()).hasSize(1);
        assertThat(outcome.warnings().get(0).getCode()).isEqualTo("YOUTUBE_NOT_EMBEDDABLE");
        assertThat(outcome.warnings().get(0).getBlockId())
                .isEqualTo("a1b2c3d4-1111-2222-3333-444455556666");

        ArgumentCaptor<LessonDocument> captor = ArgumentCaptor.forClass(LessonDocument.class);
        verify(persistence).save(captor.capture());
        JsonNode persistedYoutube = captor.getValue().getContent()
                .path("blocks").get(0).path("data");
        assertThat(persistedYoutube.path("startTime").asInt()).isEqualTo(42);
        assertThat(persistedYoutube.path("controls").asBoolean()).isTrue();
        assertThat(persistedYoutube.path("allowFullscreen").asBoolean()).isTrue();
        assertThat(persistedYoutube.has("isPlaying")).isFalse();
    }

    @Test
    @DisplayName("YouTube с пустым videoId отклоняется при публикации")
    void blankYoutubeVideoIdRejectedOnPublish() {
        Lesson lesson = new Lesson(null, "L1", 1, USER_ID);
        JsonNode content = content("""
                {"schemaVersion":1,"blocks":[{
                  "id":"a1b2c3d4-1111-2222-3333-444455556666",
                  "type":"YOUTUBE","version":1,"data":{
                    "url":"https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                    "videoId":"","title":"Видео","aspectRatio":"16:9",
                    "width":640,"height":360}
                }]}
                """);
        LessonDocument draft = document(lesson, 1, content);
        mockDraft(lesson, draft);

        assertThatThrownBy(() -> service.publish(LESSON_ID, USER_ID))
                .isInstanceOf(BusinessException.class);
        verify(persistence, never()).save(any(LessonDocument.class));
    }

    @Test
    @DisplayName("LessonDocument: PUBLISHED immutable, replaceContent запрещён")
    void publishedSnapshotIsImmutable() {
        Lesson lesson = new Lesson(null, "L1", 1, USER_ID);
        LessonDocument snapshot = new LessonDocument(lesson, 1, 1, LessonDocumentStatus.PUBLISHED,
                content("{\"schemaVersion\":1,\"blocks\":[]}"), USER_ID);

        assertThatThrownBy(() -> snapshot.replaceContent(
                content("{\"schemaVersion\":1,\"blocks\":[]}"), USER_ID))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("immutable");
    }

    private static LessonDocument document(Lesson lesson, int version, JsonNode content) {
        return new LessonDocument(lesson, version, 1, LessonDocumentStatus.DRAFT, content, USER_ID);
    }

    private static JsonNode content(String raw) {
        try {
            return MAPPER.readTree(raw);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
