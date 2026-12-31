package ru.ildar.schoolpoint.education.application.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import ru.ildar.schoolpoint.education.application.port.out.ExerciseAudioDocumentPersistencePort;
import ru.ildar.schoolpoint.education.application.port.out.PdfExerciseDocumentPersistencePort;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.domain.model.LessonDocument;
import ru.ildar.schoolpoint.education.domain.model.LessonDocumentStatus;
import ru.ildar.schoolpoint.education.infrastructure.repository.LessonDocumentRepository;
import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetRepository;

import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("MediaAssetReferenceService: единый снимок references (Lesson + Exercise)")
class MediaAssetReferenceServiceTest {

    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final String IMAGE_KEY = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    private static final String AUDIO_KEY = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
    private static final String EXERCISE_KEY = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
    private static final String EXERCISE_AUDIO_KEY = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";

    @Mock
    private LessonDocumentRepository lessonDocumentRepository;
    @Mock
    private PdfExerciseDocumentPersistencePort pdfDocumentPort;
    @Mock
    private ExerciseAudioDocumentPersistencePort exerciseAudioDocumentPort;
    @Mock
    private MediaAssetRepository mediaAssetRepository;

    private MediaAssetReferenceService referenceService() {
        return new MediaAssetReferenceService(
                lessonDocumentRepository, pdfDocumentPort, exerciseAudioDocumentPort, mediaAssetRepository, MAPPER);
    }

    @Test
    @DisplayName("Снимок объединяет Lesson-ссылки (extractTyped) и Exercise-ключи")
    void snapshotMergesLessonAndExerciseKeys() {
        Lesson lesson = mock(Lesson.class);
        LessonDocument doc = new LessonDocument(lesson, 1, 1, LessonDocumentStatus.DRAFT, json("""
                {"schemaVersion": 1, "blocks": [
                   {"id": "11111111-1111-4111-8111-111111111111", "type": "IMAGE", "version": 1, "data": {
                     "assetId": "%s"}},
                   {"id": "22222222-2222-4222-8222-222222222222", "type": "TEXT", "version": 1, "data": {
                     "children": []}},
                   {"id": "33333333-3333-4333-8333-333333333333", "type": "AUDIO", "version": 1, "data": {
                     "assetId": "%s"}}]}
                """.formatted(IMAGE_KEY, AUDIO_KEY)), 1L);
        when(lessonDocumentRepository.findActiveOrdered(any()))
                .thenReturn(new PageImpl<>(List.of(doc), PageRequest.of(0, 500), 1));
        when(pdfDocumentPort.findActiveReferencedStorageKeys()).thenReturn(List.of(EXERCISE_KEY));
        when(exerciseAudioDocumentPort.findActiveReferencedStorageKeys()).thenReturn(List.of(EXERCISE_AUDIO_KEY));

        Set<String> keys = referenceService().findAllReferencedKeys(500);

        assertThat(keys).containsExactlyInAnyOrder(IMAGE_KEY, AUDIO_KEY, EXERCISE_KEY, EXERCISE_AUDIO_KEY);
    }

    @Test
    @DisplayName("Lesson-скан пагинирован: читаются все страницы")
    void lessonScanReadsAllPages() {
        Lesson lesson = mock(Lesson.class);
        LessonDocument doc1 = new LessonDocument(lesson, 1, 1, LessonDocumentStatus.DRAFT, json("""
                {"schemaVersion": 1, "blocks": [
                  {"id": "11111111-1111-4111-8111-111111111111", "type": "IMAGE", "version": 1, "data": {
                    "assetId": "%s"}}]}
                """.formatted(IMAGE_KEY)), 1L);
        LessonDocument doc2 = new LessonDocument(lesson, 1, 1, LessonDocumentStatus.DRAFT, json("""
                {"schemaVersion": 1, "blocks": [
                  {"id": "22222222-2222-4222-8222-222222222222", "type": "AUDIO", "version": 1, "data": {
                    "assetId": "%s"}}]}
                """.formatted(AUDIO_KEY)), 1L);
        when(lessonDocumentRepository.findActiveOrdered(any()))
                .thenReturn(
                        new PageImpl<>(List.of(doc1), PageRequest.of(0, 1), 2),
                        new PageImpl<>(List.of(doc2), PageRequest.of(1, 1), 2));
        when(pdfDocumentPort.findActiveReferencedStorageKeys()).thenReturn(List.of());

        Set<String> keys = referenceService().findAllReferencedKeys(1);

        assertThat(keys).containsExactlyInAnyOrder(IMAGE_KEY, AUDIO_KEY);
        verify(lessonDocumentRepository, times(2)).findActiveOrdered(any());
    }

    @Test
    @DisplayName("isReferenced: exercise-сторона первая; при hit lesson-запрос не выполняется")
    void isReferencedChecksExerciseFirst() {
        when(pdfDocumentPort.existsActiveReference(IMAGE_KEY)).thenReturn(true);

        assertThat(referenceService().isReferenced(IMAGE_KEY)).isTrue();
        verify(exerciseAudioDocumentPort, never()).existsActiveReference(anyString());
        verify(lessonDocumentRepository, never()).existsActiveReference(anyString());
    }

    @Test
    @DisplayName("isReferenced: audio-hit защищает актив от GC без lesson-запроса")
    void isReferencedChecksAudioBeforeLesson() {
        when(pdfDocumentPort.existsActiveReference(EXERCISE_AUDIO_KEY)).thenReturn(false);
        when(exerciseAudioDocumentPort.existsActiveReference(EXERCISE_AUDIO_KEY)).thenReturn(true);

        assertThat(referenceService().isReferenced(EXERCISE_AUDIO_KEY)).isTrue();
        verify(lessonDocumentRepository, never()).existsActiveReference(anyString());
    }

    @Test
    @DisplayName("isReferenced: lesson-fallback при отсутствии exercise-ссылки")
    void isReferencedFallsBackToLesson() {
        when(pdfDocumentPort.existsActiveReference(IMAGE_KEY)).thenReturn(false);
        when(exerciseAudioDocumentPort.existsActiveReference(IMAGE_KEY)).thenReturn(false);
        when(lessonDocumentRepository.existsActiveReference(anyString())).thenReturn(true);

        assertThat(referenceService().isReferenced(IMAGE_KEY)).isTrue();
    }

    @Test
    @DisplayName("isReferenced: false, когда ссылок нет нигде")
    void isReferencedFalseWhenAbsentEverywhere() {
        when(pdfDocumentPort.existsActiveReference(IMAGE_KEY)).thenReturn(false);
        when(exerciseAudioDocumentPort.existsActiveReference(IMAGE_KEY)).thenReturn(false);
        when(lessonDocumentRepository.existsActiveReference(anyString())).thenReturn(false);

        assertThat(referenceService().isReferenced(IMAGE_KEY)).isFalse();
    }

    private static JsonNode json(String raw) {
        try {
            return MAPPER.readTree(raw);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
