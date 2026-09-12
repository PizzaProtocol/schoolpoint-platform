package ru.ildar.schoolpoint.media.application.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.application.service.LessonAccessGuard;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.media.domain.model.AssetType;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("MediaDownloadService: приватное скачивание актива")
class MediaDownloadServiceTest {

    private static final Long ASSET_ID = 10L;
    private static final Long LESSON_ID = 100L;
    private static final Long TOPIC_ID = 10L;
    private static final Long USER_ID = 1L;
    private static final String STORAGE_KEY = "test-storage-key";

    @Mock
    private MediaAssetQueryService mediaAssetQueryService;
    @Mock
    private MediaStorage mediaStorage;
    @Mock
    private LessonAccessGuard lessonAccessGuard;

    private MediaDownloadService service;

    @BeforeEach
    void setUp() {
        service = new MediaDownloadService(mediaAssetQueryService, mediaStorage, lessonAccessGuard);
    }

    @Test
    @DisplayName("requireAccessibleAsset: asset belongs to lesson + lesson readable → OK")
    void requireAccessibleAssetSuccess() {
        MediaAsset asset = asset();
        Lesson lesson = lesson();
        when(mediaAssetQueryService.requireAsset(ASSET_ID)).thenReturn(asset);
        when(lessonAccessGuard.requireLessonReadable(LESSON_ID, TOPIC_ID, USER_ID)).thenReturn(lesson);

        MediaAsset result = service.requireAccessibleAsset(ASSET_ID, LESSON_ID, TOPIC_ID, USER_ID);
        assertThat(result).isEqualTo(asset);
    }

    @Test
    @DisplayName("requireAccessibleAsset: asset belongs to different lesson → AccessDenied")
    void requireAccessibleAssetWrongLesson() {
        MediaAsset asset = assetDifferentLesson();
        when(mediaAssetQueryService.requireAsset(ASSET_ID)).thenReturn(asset);

        assertThatThrownBy(() -> service.requireAccessibleAsset(ASSET_ID, LESSON_ID, TOPIC_ID, USER_ID))
                .isInstanceOf(org.springframework.security.access.AccessDeniedException.class)
                .hasMessageContaining("does not belong to lesson");
    }

    @Test
    @DisplayName("open: storageKey → stream from storage")
    void openStreamsStoredContent() throws Exception {
        when(mediaStorage.open(STORAGE_KEY))
                .thenReturn(new ByteArrayInputStream("data".getBytes()));

        InputStream stream = service.open(STORAGE_KEY);
        assertThat(stream.readAllBytes()).containsExactly("data".getBytes());
        verify(mediaStorage).open(STORAGE_KEY);
    }

    @Test
    @DisplayName("open: file missing in storage → NotFoundException")
    void missingStoredFileThrowsNotFound() throws IOException {
        doThrow(new IOException("no such file")).when(mediaStorage).open(STORAGE_KEY);

        assertThatThrownBy(() -> service.open(STORAGE_KEY))
                .isInstanceOf(NotFoundException.class)
                .hasMessageContaining("Stored file not found");
    }

    private static MediaAsset asset() {
        Lesson lesson = lessonWithId(LESSON_ID);
        MediaAsset asset = new MediaAsset(lesson, AssetType.FILE, "doc.pdf", STORAGE_KEY,
                "application/pdf", 10L, "abc", 1L);
        return asset;
    }

    private static MediaAsset assetDifferentLesson() {
        Lesson otherLesson = lessonWithId(999L);
        MediaAsset asset = new MediaAsset(otherLesson, AssetType.FILE, "doc.pdf", STORAGE_KEY,
                "application/pdf", 10L, "abc", 1L);
        return asset;
    }

    private static Lesson lesson() {
        return lessonWithId(LESSON_ID);
    }

    private static Lesson lessonWithId(Long id) {
        Lesson lesson = mock(Lesson.class);
        lenient().when(lesson.getId()).thenReturn(id);
        return lesson;
    }
}