package ru.ildar.schoolpoint.education.application.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.education.domain.document.BlockAssetReference;
import ru.ildar.schoolpoint.education.domain.document.BlockType;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.media.domain.model.AssetType;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;
import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetRepository;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("LessonDocumentAssetValidationService: ownership + соответствие BlockType ↔ AssetType одним batch")
class LessonDocumentAssetValidationServiceTest {

    private static final Long LESSON_ID = 200L;
    private static final Long OTHER_LESSON_ID = 777L;
    private static final Long USER_ID = 1L;

    private static final String IMAGE_KEY = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    private static final String FILE_KEY = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    private static final String AUDIO_KEY = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
    private static final String PDF_FILE_KEY = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
    private static final String UNKNOWN_KEY = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";

    @Mock
    private MediaAssetRepository mediaAssetRepository;

    private LessonDocumentAssetValidationService validation;

    private Lesson lesson;

    @BeforeEach
    void setUp() {
        validation = new LessonDocumentAssetValidationService(mediaAssetRepository);
        lesson = mock(Lesson.class);
        when(lesson.getId()).thenReturn(LESSON_ID);
    }

    @Test
    @DisplayName("Пустые ссылки — проверка пропускается без обращения к БД")
    void emptyReferencesSkipRepository() {
        assertThatCode(() -> validation.validateReferences(LESSON_ID, List.of()))
                .doesNotThrowAnyException();
        assertThatCode(() -> validation.validateReferences(LESSON_ID, null))
                .doesNotThrowAnyException();
        verify(mediaAssetRepository, never()).findByStorageKeyInAndIsDeletedFalse(anyCollection());
    }

    @Test
    @DisplayName("Все четыре canonical mapping проходят одним batch-запросом")
    void allCanonicalMappingsPassInSingleBatch() {
        when(mediaAssetRepository.findByStorageKeyInAndIsDeletedFalse(anyCollection()))
                .thenReturn(List.of(
                        asset(AssetType.IMAGE, IMAGE_KEY),
                        asset(AssetType.FILE, FILE_KEY),
                        asset(AssetType.FILE, PDF_FILE_KEY),
                        asset(AssetType.AUDIO, AUDIO_KEY)));

        assertThatCode(() -> validation.validateReferences(LESSON_ID, List.of(
                        new BlockAssetReference(BlockType.IMAGE, IMAGE_KEY),
                        new BlockAssetReference(BlockType.FILE, FILE_KEY),
                        new BlockAssetReference(BlockType.PDF, PDF_FILE_KEY),
                        new BlockAssetReference(BlockType.AUDIO, AUDIO_KEY))))
                .doesNotThrowAnyException();

        verify(mediaAssetRepository, times(1))
                .findByStorageKeyInAndIsDeletedFalse(argThat(keys ->
                        keys.size() == 4 && keys.containsAll(
                                List.of(IMAGE_KEY, FILE_KEY, PDF_FILE_KEY, AUDIO_KEY))));
    }

    @Test
    @DisplayName("AUDIO-блок с IMAGE-asset отклоняется (сообщение: фактический/ожидаемый тип)")
    void audioBlockWithImageAssetRejected() {
        when(mediaAssetRepository.findByStorageKeyInAndIsDeletedFalse(anyCollection()))
                .thenReturn(List.of(asset(AssetType.IMAGE, IMAGE_KEY)));

        assertThatThrownBy(() -> validation.validateReferences(LESSON_ID,
                        List.of(new BlockAssetReference(BlockType.AUDIO, IMAGE_KEY))))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("IMAGE")
                .hasMessageContaining("AUDIO")
                .hasMessageContaining("expected");
    }

    @Test
    @DisplayName("IMAGE-блок с AUDIO-asset отклоняется")
    void imageBlockWithAudioAssetRejected() {
        when(mediaAssetRepository.findByStorageKeyInAndIsDeletedFalse(anyCollection()))
                .thenReturn(List.of(asset(AssetType.AUDIO, AUDIO_KEY)));

        assertThatThrownBy(() -> validation.validateReferences(LESSON_ID,
                        List.of(new BlockAssetReference(BlockType.IMAGE, AUDIO_KEY))))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("AUDIO")
                .hasMessageContaining("IMAGE");
    }

    @Test
    @DisplayName("PDF-блок с IMAGE-asset отклоняется (PDF ожидает FILE)")
    void pdfBlockWithImageAssetRejected() {
        when(mediaAssetRepository.findByStorageKeyInAndIsDeletedFalse(anyCollection()))
                .thenReturn(List.of(asset(AssetType.IMAGE, IMAGE_KEY)));

        assertThatThrownBy(() -> validation.validateReferences(LESSON_ID,
                        List.of(new BlockAssetReference(BlockType.PDF, IMAGE_KEY))))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("PDF")
                .hasMessageContaining("FILE");
    }

    @Test
    @DisplayName("EPUB-блок с IMAGE-asset отклоняется (EPUB ожидает FILE, как PDF)")
    void epubBlockWithImageAssetRejected() {
        when(mediaAssetRepository.findByStorageKeyInAndIsDeletedFalse(anyCollection()))
                .thenReturn(List.of(asset(AssetType.IMAGE, IMAGE_KEY)));

        assertThatThrownBy(() -> validation.validateReferences(LESSON_ID,
                        List.of(new BlockAssetReference(BlockType.EPUB, IMAGE_KEY))))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("EPUB")
                .hasMessageContaining("FILE");
    }

    @Test
    @DisplayName("FILE-блок с IMAGE-asset отклоняется")
    void fileBlockWithImageAssetRejected() {
        when(mediaAssetRepository.findByStorageKeyInAndIsDeletedFalse(anyCollection()))
                .thenReturn(List.of(asset(AssetType.IMAGE, IMAGE_KEY)));

        assertThatThrownBy(() -> validation.validateReferences(LESSON_ID,
                        List.of(new BlockAssetReference(BlockType.FILE, IMAGE_KEY))))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("incompatible");
    }

    @Test
    @DisplayName("Несуществующий/удалённый asset отклоняется")
    void unknownAssetRejected() {
        when(mediaAssetRepository.findByStorageKeyInAndIsDeletedFalse(anyCollection()))
                .thenReturn(List.of());

        assertThatThrownBy(() -> validation.validateReferences(LESSON_ID,
                        List.of(new BlockAssetReference(BlockType.AUDIO, UNKNOWN_KEY))))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("unknown or deleted")
                .hasMessageContaining(UNKNOWN_KEY);
    }

    @Test
    @DisplayName("Asset другого урока отклоняется (type корректен, ownership — нет)")
    void foreignLessonAssetRejected() {
        Lesson otherLesson = mock(Lesson.class);
        when(otherLesson.getId()).thenReturn(OTHER_LESSON_ID);
        when(mediaAssetRepository.findByStorageKeyInAndIsDeletedFalse(anyCollection()))
                .thenReturn(List.of(new MediaAsset(otherLesson, AssetType.AUDIO,
                        "track.mp3", AUDIO_KEY, "audio/mpeg", 120L, "sha256", USER_ID)));

        assertThatThrownBy(() -> validation.validateReferences(LESSON_ID,
                        List.of(new BlockAssetReference(BlockType.AUDIO, AUDIO_KEY))))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("not owned");
    }

    @Test
    @DisplayName("Lesson-less (reusable) asset в LessonDocument отклоняется")
    void lessonLessAssetRejected() {
        when(mediaAssetRepository.findByStorageKeyInAndIsDeletedFalse(anyCollection()))
                .thenReturn(List.of(new MediaAsset(AssetType.AUDIO,
                        "shared.mp3", AUDIO_KEY, "audio/mpeg", 120L, "sha256", USER_ID)));

        assertThatThrownBy(() -> validation.validateReferences(LESSON_ID,
                        List.of(new BlockAssetReference(BlockType.AUDIO, AUDIO_KEY))))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("not owned");
    }

    @Test
    @DisplayName("Один asset двумя совместимыми блоками — допустимо, batch один (дедупликация ключей)")
    void sameAssetTwiceCompatiblePassesWithSingleBatch() {
        when(mediaAssetRepository.findByStorageKeyInAndIsDeletedFalse(anyCollection()))
                .thenReturn(List.of(asset(AssetType.AUDIO, AUDIO_KEY)));

        assertThatCode(() -> validation.validateReferences(LESSON_ID, List.of(
                        new BlockAssetReference(BlockType.AUDIO, AUDIO_KEY),
                        new BlockAssetReference(BlockType.AUDIO, AUDIO_KEY))))
                .doesNotThrowAnyException();

        verify(mediaAssetRepository, times(1))
                .findByStorageKeyInAndIsDeletedFalse(argThat(keys ->
                        keys.size() == 1 && keys.contains(AUDIO_KEY)));
    }

    @Test
    @DisplayName("Конфликтующие ожидания: IMAGE→X проходит, AUDIO→X при X=IMAGE — нет")
    void conflictingExpectationsRejectIncompatibleReference() {
        when(mediaAssetRepository.findByStorageKeyInAndIsDeletedFalse(anyCollection()))
                .thenReturn(List.of(asset(AssetType.IMAGE, IMAGE_KEY)));

        assertThatThrownBy(() -> validation.validateReferences(LESSON_ID, List.of(
                        new BlockAssetReference(BlockType.IMAGE, IMAGE_KEY),
                        new BlockAssetReference(BlockType.AUDIO, IMAGE_KEY))))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("AUDIO")
                .hasMessageContaining("expected");
    }

    private MediaAsset asset(AssetType type, String storageKey) {
        return new MediaAsset(lesson, type, "file", storageKey, "application/octet-stream", 100L, "sha256", USER_ID);
    }
}
