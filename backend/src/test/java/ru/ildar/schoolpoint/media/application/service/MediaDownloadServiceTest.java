package ru.ildar.schoolpoint.media.application.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.media.domain.model.AssetType;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("MediaDownloadService: приватное скачивание актива")
class MediaDownloadServiceTest {

    private static final Long ASSET_ID = 10L;

    @Mock
    private MediaAssetQueryService mediaAssetQueryService;
    @Mock
    private MediaStorage mediaStorage;

    private MediaDownloadService service;

    @BeforeEach
    void setUp() {
        service = new MediaDownloadService(mediaAssetQueryService, mediaStorage);
    }

    @Test
    @DisplayName("Найденный актив → поток из storage")
    void openStreamsStoredContent() throws Exception {
        MediaAsset asset = asset();
        when(mediaAssetQueryService.requireAsset(ASSET_ID)).thenReturn(asset);
        when(mediaStorage.open(asset.getStorageKey()))
                .thenReturn(new ByteArrayInputStream("data".getBytes()));

        InputStream stream = service.open(ASSET_ID);
        assertThat(stream.readAllBytes()).containsExactly("data".getBytes());
        verify(mediaStorage).open(asset.getStorageKey());
    }

    @Test
    @DisplayName("Отсутствующий актив → NotFoundException, storage не вызывается")
    void missingAssetThrowsNotFound() {
        when(mediaAssetQueryService.requireAsset(ASSET_ID)).thenThrow(new NotFoundException("Media asset not found: 1"));

        assertThatThrownBy(() -> service.open(ASSET_ID))
                .isInstanceOf(NotFoundException.class);
        verifyNoInteractions(mediaStorage);
    }

    @Test
    @DisplayName("Файл отсутствует в storage → NotFoundException")
    void missingStoredFileThrowsNotFound() throws IOException {
        MediaAsset asset = asset();
        when(mediaAssetQueryService.requireAsset(ASSET_ID)).thenReturn(asset);
        doThrow(new IOException("no such file")).when(mediaStorage).open(asset.getStorageKey());

        assertThatThrownBy(() -> service.open(ASSET_ID))
                .isInstanceOf(NotFoundException.class)
                .hasMessageContaining("Stored file not found");
    }

    private static MediaAsset asset() {
        Lesson lesson = new Lesson(null, "L1", "Lesson", null, 30, 1, 1L);
        return new MediaAsset(lesson, AssetType.FILE, "doc.pdf", UUID.randomUUID().toString(),
                "application/pdf", 10L, "abc", 1L);
    }
}