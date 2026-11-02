package ru.ildar.schoolpoint.media.application.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockMultipartFile;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;
import ru.ildar.schoolpoint.media.config.MediaProperties;
import ru.ildar.schoolpoint.media.domain.model.AssetType;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;

import java.io.InputStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("MediaUploadService.uploadExerciseAudio — Phase 6.1")
class ExerciseAudioUploadTest {

    private static final Long USER_ID = 1L;

    @Mock
    private EducationLessonRepository lessonRepository;
    @Mock
    private ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetRepository mediaAssetRepository;
    @Mock
    private MediaStorage mediaStorage;
    @Mock
    private Audit audit;
    @Mock
    private MediaAssetQueryService mediaAssetQueryService;
    @Mock
    private ru.ildar.schoolpoint.education.application.port.out.ExerciseAudioDocumentPersistencePort exerciseAudioDocumentPort;
    @Mock
    private ru.ildar.schoolpoint.education.application.port.out.ExercisePersistencePort exercisePersistencePort;
    @Mock
    private ru.ildar.schoolpoint.context.SchoolContext schoolContext;

    private MediaProperties mediaProperties;
    private MediaUploadService service;

    @BeforeEach
    void setUp() {
        mediaProperties = new MediaProperties();
        ru.ildar.schoolpoint.audit.dsl.AuditDsl mockDsl = org.mockito.Mockito.mock(ru.ildar.schoolpoint.audit.dsl.AuditDsl.class, org.mockito.Mockito.RETURNS_SELF);
        org.mockito.Mockito.lenient().when(audit.record()).thenReturn(mockDsl);
        service = new MediaUploadService(
                audit,
                lessonRepository,
                mediaAssetRepository,
                mediaStorage,
                mediaProperties,
                mediaAssetQueryService,
                exerciseAudioDocumentPort,
                exercisePersistencePort,
                schoolContext);
        try {
            lenient().doAnswer(inv -> {
                try (InputStream in = inv.getArgument(1)) {
                    in.readAllBytes();
                }
                return null;
            }).when(mediaStorage).save(any(String.class), any(InputStream.class));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
        lenient().when(mediaAssetRepository.save(any(MediaAsset.class)))
                .thenAnswer(inv -> inv.getArgument(0));
    }

    private static byte[] id3Bytes() {
        byte[] head = new byte[32];
        head[0] = 0x49; // 'I'
        head[1] = 0x44; // 'D'
        head[2] = 0x33; // '3'
        head[3] = 0x04;
        return head;
    }

    private static byte[] wavBytes() {
        byte[] head = new byte[16];
        head[0] = 0x52; // 'R'
        head[1] = 0x49; // 'I'
        head[2] = 0x46; // 'F'
        head[3] = 0x46; // 'F'
        head[8] = 0x57; // 'W'
        head[9] = 0x41; // 'A'
        head[10] = 0x56; // 'V'
        head[11] = 0x45; // 'E'
        return head;
    }

    @Test
    @DisplayName("Валидный MP3 (ID3) сохраняется как lesson-less AUDIO")
    void uploadsMp3AsLessonLessAudio() {
        MockMultipartFile file = new MockMultipartFile(
                "file", "track.mp3", "audio/mpeg", id3Bytes());

        MediaAsset asset = service.uploadExerciseAudio(file, USER_ID);

        assertThat(asset.getAssetType()).isEqualTo(AssetType.AUDIO);
        assertThat(asset.getLesson()).isNull();
        assertThat(asset.getMimeType()).isEqualTo("audio/mpeg");
    }

    @Test
    @DisplayName("Валидный WAV сохраняется как AUDIO")
    void uploadsWavAsAudio() {
        MockMultipartFile file = new MockMultipartFile(
                "file", "take.wav", "audio/wav", wavBytes());

        MediaAsset asset = service.uploadExerciseAudio(file, USER_ID);

        assertThat(asset.getAssetType()).isEqualTo(AssetType.AUDIO);
        assertThat(asset.getMimeType()).isEqualTo("audio/wav");
    }

    @Test
    @DisplayName("PDF (FILE) отклонён для exercise audio")
    void rejectsPdfForExerciseAudio() {
        MockMultipartFile file = new MockMultipartFile(
                "file", "doc.pdf", "application/pdf", "%PDF-1.4".getBytes());

        assertThatThrownBy(() -> service.uploadExerciseAudio(file, USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("Only audio files");
    }

    @Test
    @DisplayName("PNG (IMAGE) отклонён для exercise audio")
    void rejectsImageForExerciseAudio() {
        byte[] png = new byte[]{(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A,
                0, 0, 0, 0, 0, 0, 0, 0};
        MockMultipartFile file = new MockMultipartFile(
                "file", "photo.png", "image/png", png);

        assertThatThrownBy(() -> service.uploadExerciseAudio(file, USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("Only audio files");
    }

    @Test
    @DisplayName("Неразрешённое расширение отклонено allowlist-политикой")
    void rejectsUnknownExtension() {
        MockMultipartFile file = new MockMultipartFile(
                "file", "track.xyz", "application/octet-stream", id3Bytes());

        assertThatThrownBy(() -> service.uploadExerciseAudio(file, USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("not allowed");
    }

    @Test
    @DisplayName("Аудио-контент, не совпадающий с расширением, отклонён (magic bytes)")
    void rejectsContentMismatch() {
        MockMultipartFile file = new MockMultipartFile(
                "file", "fake.mp3", "audio/mpeg", wavBytes());

        assertThatThrownBy(() -> service.uploadExerciseAudio(file, USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("does not match");
    }

    @Test
    @DisplayName("Пустой файл отклонён")
    void rejectsEmptyFile() {
        MockMultipartFile file = new MockMultipartFile(
                "file", "empty.mp3", "audio/mpeg", new byte[0]);

        assertThatThrownBy(() -> service.uploadExerciseAudio(file, USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("empty");
    }

    @Test
    @DisplayName("Превышение AUDIO-лимита отклонено")
    void rejectsOversizedAudio() {
        mediaProperties.setAudioMaxBytes(16L);
        MockMultipartFile file = new MockMultipartFile(
                "file", "big.mp3", "audio/mpeg", id3Bytes());

        assertThatThrownBy(() -> service.uploadExerciseAudio(file, USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("exceeds the limit");
    }
}
