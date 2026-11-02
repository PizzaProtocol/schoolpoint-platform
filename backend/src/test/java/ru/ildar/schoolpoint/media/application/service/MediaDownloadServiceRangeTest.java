package ru.ildar.schoolpoint.media.application.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.application.service.LessonAccessGuard;

import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetRepository;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("MediaDownloadService.openBounded: окно байтов для Range-стриминга (Phase 2)")
class MediaDownloadServiceRangeTest {

    private static final String STORAGE_KEY = "audio-uuid";
    private static final byte[] CONTENT = "0123456789abcdef".getBytes();

    @Mock
    private MediaAssetQueryService mediaAssetQueryService;
    @Mock
    private MediaStorage mediaStorage;
    @Mock
    private LessonAccessGuard lessonAccessGuard;
    @Mock
    private MediaAssetRepository mediaAssetRepository;

    private MediaDownloadService service;

    @BeforeEach
    void setUp() {
        service = new MediaDownloadService(mediaAssetQueryService, mediaStorage, lessonAccessGuard);
    }

    @Test
    @DisplayName("Возвращает ровно запрошенное окно [offset, offset+length)")
    void returnsExactWindow() throws Exception {
        when(mediaStorage.open(STORAGE_KEY)).thenReturn(new ByteArrayInputStream(CONTENT));

        try (InputStream window = service.openBounded(STORAGE_KEY, 4, 6)) {
            assertThat(window.readAllBytes()).containsExactly("456789".getBytes());
        }
        verify(mediaStorage).open(STORAGE_KEY);
    }

    @Test
    @DisplayName("Окно от начала файла")
    void windowFromStart() throws Exception {
        when(mediaStorage.open(STORAGE_KEY)).thenReturn(new ByteArrayInputStream(CONTENT));

        try (InputStream window = service.openBounded(STORAGE_KEY, 0, 4)) {
            assertThat(window.readAllBytes()).containsExactly("0123".getBytes());
        }
    }

    @Test
    @DisplayName("Длина окна ограничена: дальше конца окна — EOF, а не данные файла")
    void windowIsLengthCapped() throws Exception {
        when(mediaStorage.open(STORAGE_KEY)).thenReturn(new ByteArrayInputStream(CONTENT));

        try (InputStream window = service.openBounded(STORAGE_KEY, 0, 4)) {
            assertThat(window.read()).isEqualTo('0');
            assertThat(window.read(new byte[16], 0, 16)).isEqualTo(3);
            assertThat(window.read()).isEqualTo(-1);
            assertThat(window.read(new byte[4], 0, 4)).isEqualTo(-1);
        }
    }

    @Test
    @DisplayName("Отсутствующий файл в storage → NotFoundException")
    void missingFileThrowsNotFound() throws Exception {
        when(mediaStorage.open(STORAGE_KEY)).thenThrow(new IOException("no such file"));

        assertThatThrownBy(() -> service.openBounded(STORAGE_KEY, 0, 10))
                .isInstanceOf(NotFoundException.class)
                .hasMessageContaining(STORAGE_KEY);
    }

    @Test
    @DisplayName("Сквозной проход через реальный LocalFileStorage: окно = точные байты файла")
    void realFilesystemWindowIsByteExact(@org.junit.jupiter.api.io.TempDir java.nio.file.Path tempDir)
            throws Exception {
        ru.ildar.schoolpoint.media.config.MediaProperties properties =
                new ru.ildar.schoolpoint.media.config.MediaProperties();
        properties.setStoragePath(tempDir.toString());
        ru.ildar.schoolpoint.media.infrastructure.storage.LocalFileStorage realStorage =
                new ru.ildar.schoolpoint.media.infrastructure.storage.LocalFileStorage(properties, mediaAssetRepository);
        MediaDownloadService realService =
                new MediaDownloadService(mediaAssetQueryService, realStorage, lessonAccessGuard);

        byte[] content = new byte[8192];
        for (int i = 0; i < content.length; i++) {
            content[i] = (byte) (i % 251);
        }
        realStorage.save(STORAGE_KEY, new ByteArrayInputStream(content));

        try (InputStream window = realService.openBounded(STORAGE_KEY, 1000, 512)) {
            byte[] expected = java.util.Arrays.copyOfRange(content, 1000, 1512);
            assertThat(window.readAllBytes()).containsExactly(expected);
        }
    }
}
