package ru.ildar.schoolpoint.media.application.service;

import ru.ildar.schoolpoint.audit.dsl.Audit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockMultipartFile;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.media.application.dto.MediaAssetResponse;
import ru.ildar.schoolpoint.media.config.MediaProperties;
import ru.ildar.schoolpoint.media.domain.model.AssetType;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;
import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetRepository;

import java.io.IOException;
import java.io.InputStream;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.Optional;
import java.util.regex.Pattern;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("MediaUploadService AUDIO: загрузка аудио через общий pipeline (Phase 2)")
class MediaAudioUploadTest {

    private static final Long LESSON_ID = 200L;
    private static final Long USER_ID = 1L;
    private static final long AUDIO_LIMIT = 50L * 1024 * 1024;
    private static final Pattern UUID_PATTERN =
            Pattern.compile("^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$");

    @Mock
    private EducationLessonRepository lessonRepository;
    @Mock
    private MediaAssetRepository mediaAssetRepository;
    @Mock
    private Audit audit;
    @Mock
    private MediaStorage mediaStorage;
    @Mock
    private MediaAssetQueryService mediaAssetQueryService;
    @Mock
    private ru.ildar.schoolpoint.education.application.port.out.ExerciseAudioDocumentPersistencePort audioDocumentPort;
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
                audioDocumentPort,
                exercisePersistencePort,
                schoolContext);
    }

    @Test
    @DisplayName("Лимит AUDIO по умолчанию — 50 MB и конфигурируется")
    void audioLimitDefaultsTo50Mb() {
        assertThat(mediaProperties.maxBytesFor(AssetType.AUDIO)).isEqualTo(AUDIO_LIMIT);
        mediaProperties.setAudioMaxBytes(1024L);
        assertThat(mediaProperties.maxBytesFor(AssetType.AUDIO)).isEqualTo(1024L);
        assertThat(mediaProperties.getAudioMaxBytes()).isEqualTo(1024L);
    }

    @Test
    @DisplayName("Валидный MP3 (ID3) сохраняется как AUDIO с метаданными и SHA-256")
    void uploadValidMp3() throws Exception {
        byte[] content = concat(new byte[]{0x49, 0x44, 0x33, 0x04, 0x00}, "audio-data".getBytes());
        MediaAssetResponse response = upload("track.mp3", "audio/mpeg", content);

        assertThat(response.getAssetType()).isEqualTo(AssetType.AUDIO);
        assertThat(response.getMimeType()).isEqualTo("audio/mpeg");
        assertThat(response.getSizeBytes()).isEqualTo((long) content.length);
        assertThat(response.getSha256()).isEqualTo(sha256Hex(content));

        ArgumentCaptor<MediaAsset> captor = ArgumentCaptor.forClass(MediaAsset.class);
        verify(mediaAssetRepository).save(captor.capture());
        MediaAsset asset = captor.getValue();
        assertThat(asset.getAssetType()).isEqualTo(AssetType.AUDIO);
        assertThat(asset.getStorageKey()).matches(UUID_PATTERN);
        assertThat(asset.getLesson().getId()).isEqualTo(LESSON_ID);
        assertThat(asset.getCreatedBy()).isEqualTo(USER_ID);
    }

    @Test
    @DisplayName("Валидные WAV / OGG / M4A / WEBA сохраняются как AUDIO")
    void uploadOtherAudioFormats() {
        record Case(String name, String mime, byte[] head) {}
        Case[] cases = {
                new Case("sound.wav", "audio/wav",
                        bytes(0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x41, 0x56, 0x45)),
                new Case("sound.ogg", "audio/ogg", bytes(0x4F, 0x67, 0x67, 0x53, 0x00, 0x02)),
                new Case("sound.m4a", "audio/mp4", ftyp()),
                new Case("sound.weba", "audio/webm", bytes(0x1A, 0x45, 0xDF, 0xA3, 0x00)),
        };
        for (Case c : cases) {
            MediaAssetResponse response = upload(c.name(), c.mime(), c.head());
            assertThat(response.getAssetType()).as(c.name()).isEqualTo(AssetType.AUDIO);
            assertThat(response.getMimeType()).as(c.name()).isEqualTo(c.mime());
        }
    }

    @Test
    @DisplayName("MP3 без ID3 (frame sync) принимается")
    void uploadMp3FrameSync() {
        MediaAssetResponse response =
                upload("track.mp3", "audio/mpeg", bytes(0xFF, 0xFB, 0x90, 0x00, 0x11, 0x22));
        assertThat(response.getAssetType()).isEqualTo(AssetType.AUDIO);
    }

    @Test
    @DisplayName("Неподдерживаемое расширение (flac) отклоняется")
    void rejectsUnsupportedExtension() {
        when(lessonRepository.findByIdAndIsDeletedFalse(LESSON_ID)).thenReturn(Optional.of(lesson()));
        assertThatThrownBy(() -> service.upload(LESSON_ID,
                new MockMultipartFile("file", "track.flac", "audio/flac", bytes(0x66, 0x4C, 0x61, 0x43)),
                USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("not allowed");
    }

    @Test
    @DisplayName("Валидное расширение + чужой контент (mp3 с PNG) отклоняется")
    void rejectsInvalidMagicBytes() {
        when(lessonRepository.findByIdAndIsDeletedFalse(LESSON_ID)).thenReturn(Optional.of(lesson()));
        assertThatThrownBy(() -> service.upload(LESSON_ID,
                new MockMultipartFile("file", "fake.mp3", "audio/mpeg",
                        bytes(0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A)),
                USER_ID))
                .isInstanceOf(BusinessException.class);
    }

    @Test
    @DisplayName("Аудио больше лимита отклоняется")
    void rejectsOversizedAudio() {
        mediaProperties.setAudioMaxBytes(10L);
        when(lessonRepository.findByIdAndIsDeletedFalse(LESSON_ID)).thenReturn(Optional.of(lesson()));
        byte[] content = new byte[11];
        content[0] = 0x49;
        content[1] = 0x44;
        content[2] = 0x33;
        assertThatThrownBy(() -> service.upload(LESSON_ID,
                new MockMultipartFile("file", "big.mp3", "audio/mpeg", content), USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("exceeds the limit");
    }

    @Test
    @DisplayName("Пустой аудиофайл отклоняется")
    void rejectsEmptyFile() {
        assertThatThrownBy(() -> service.upload(LESSON_ID,
                new MockMultipartFile("file", "empty.mp3", "audio/mpeg", new byte[0]), USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("empty");
    }

    @Test
    @DisplayName("Существующие типы (IMAGE) не затронуты")
    void existingImageFlowUnaffected() {
        byte[] content = concat(
                new byte[]{(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A}, "img".getBytes());
        MediaAssetResponse response = upload("diagram.png", "image/png", content);
        assertThat(response.getAssetType()).isEqualTo(AssetType.IMAGE);
        assertThat(response.getMimeType()).isEqualTo("image/png");
    }

    // ── Helpers ──────────────────────────────────────────────────────────

    private MediaAssetResponse upload(String filename, String contentType, byte[] content) {
        when(lessonRepository.findByIdAndIsDeletedFalse(LESSON_ID)).thenReturn(Optional.of(lesson()));
        consumeStreamOnSave();
        when(mediaAssetRepository.save(any(MediaAsset.class))).thenAnswer(inv -> inv.getArgument(0));
        when(mediaAssetQueryService.toResponse(any(MediaAsset.class))).thenAnswer(inv -> {
            MediaAsset a = inv.getArgument(0);
            return new MediaAssetResponse(a.getId(), LESSON_ID, a.getAssetType(), a.getOriginalName(),
                    a.getMimeType(), a.getSizeBytes(), a.getSha256(), a.getCreatedAt(), a.getStorageKey());
        });
        return service.upload(LESSON_ID,
                new MockMultipartFile("file", filename, contentType, content), USER_ID);
    }

    private void consumeStreamOnSave() {
        try {
            org.mockito.Mockito.doAnswer(inv -> {
                try (InputStream in = inv.getArgument(1)) {
                    in.readAllBytes();
                }
                return null;
            }).when(mediaStorage).save(any(String.class), any(InputStream.class));
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }

    private static Lesson lesson() {
        Lesson lesson = new Lesson(null, "L1", 1, USER_ID);
        org.springframework.test.util.ReflectionTestUtils.setField(lesson, "id", LESSON_ID);
        return lesson;
    }

    private static byte[] ftyp() {
        byte[] head = new byte[12];
        head[4] = 0x66;
        head[5] = 0x74;
        head[6] = 0x79;
        head[7] = 0x70;
        return head;
    }

    private static byte[] bytes(int... values) {
        byte[] result = new byte[values.length];
        for (int i = 0; i < values.length; i++) {
            result[i] = (byte) values[i];
        }
        return result;
    }

    private static byte[] concat(byte[] a, byte[] b) {
        byte[] result = new byte[a.length + b.length];
        System.arraycopy(a, 0, result, 0, a.length);
        System.arraycopy(b, 0, result, a.length, b.length);
        return result;
    }

    private static String sha256Hex(byte[] content) throws Exception {
        return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(content));
    }
}
