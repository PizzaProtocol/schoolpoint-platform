package ru.ildar.schoolpoint.media.application.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockMultipartFile;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.media.application.dto.MediaAssetResponse;
import ru.ildar.schoolpoint.media.config.MediaProperties;
import ru.ildar.schoolpoint.media.domain.model.AssetType;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;
import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetRepository;
import ru.ildar.schoolpoint.education.application.port.out.ExerciseAudioDocumentPersistencePort;
import ru.ildar.schoolpoint.education.application.port.out.ExercisePersistencePort;
import ru.ildar.schoolpoint.context.SchoolContext;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("MediaUploadService: конвейер загрузки актива")
class MediaUploadServiceTest {

    private static final Long LESSON_ID = 200L;
    private static final Long USER_ID = 1L;
    private static final Pattern UUID_PATTERN =
            Pattern.compile("^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$");

    @Mock
    private EducationLessonRepository lessonRepository;
    @Mock
    private MediaAssetRepository mediaAssetRepository;
    @Mock
    private MediaStorage mediaStorage;
    @Mock
    private MediaAssetQueryService mediaAssetQueryService;
    @Mock
    private Audit audit;
    @Mock
    private ExerciseAudioDocumentPersistencePort exerciseAudioDocumentPort;
    @Mock
    private ExercisePersistencePort exercisePersistencePort;
    @Mock
    private SchoolContext schoolContext;

    private MediaProperties mediaProperties;
    private MediaUploadService service;

    @BeforeEach
    void setUp() {
        mediaProperties = new MediaProperties();
        ru.ildar.schoolpoint.audit.dsl.AuditDsl mockDsl = org.mockito.Mockito.mock(ru.ildar.schoolpoint.audit.dsl.AuditDsl.class, org.mockito.Mockito.RETURNS_SELF);
        org.mockito.Mockito.lenient().when(audit.record()).thenReturn(mockDsl);
        service = new MediaUploadService(
                audit, lessonRepository, mediaAssetRepository, mediaStorage, mediaProperties,
                mediaAssetQueryService, exerciseAudioDocumentPort, exercisePersistencePort, schoolContext);
    }

    private void mockSaveAndResponse() {
        consumeStreamOnSave();
        when(mediaAssetRepository.save(any(MediaAsset.class))).thenAnswer(inv -> inv.getArgument(0));
        when(mediaAssetQueryService.toResponse(any(MediaAsset.class))).thenAnswer(inv -> {
            MediaAsset a = inv.getArgument(0);
            return new MediaAssetResponse(a.getId(), LESSON_ID, a.getAssetType(), a.getOriginalName(),
                    a.getMimeType(), a.getSizeBytes(), a.getSha256(), a.getCreatedAt(), a.getStorageKey());
        });
    }

    /** Реальная реализация storage читает поток (и, тем самым, заполняет SHA-256). */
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

    @Test
    @DisplayName("Успешная загрузка PNG: magic, extension, MIME, размер, SHA-256, server key")
    void uploadSuccess() throws IOException {
        byte[] content = pngBytes("hello");
        when(lessonRepository.findByIdAndIsDeletedFalse(LESSON_ID)).thenReturn(Optional.of(lesson()));
        mockSaveAndResponse();

        MediaAssetResponse response = service.upload(LESSON_ID,
                new MockMultipartFile("file", "diagram.png", "image/png", content), USER_ID);

        assertThat(response.getLessonId()).isEqualTo(LESSON_ID);
        assertThat(response.getAssetType()).isEqualTo(AssetType.IMAGE);
        assertThat(response.getMimeType()).isEqualTo("image/png");
        assertThat(response.getOriginalName()).isEqualTo("diagram.png");
        assertThat(response.getSizeBytes()).isEqualTo((long) content.length);
        assertThat(response.getSha256()).isEqualTo(sha256Hex(content));

        ArgumentCaptor<String> keyCaptor = ArgumentCaptor.forClass(String.class);
        verify(mediaStorage).save(keyCaptor.capture(), any(InputStream.class));
        assertThat(keyCaptor.getValue()).as("storage key is a raw server-generated UUID")
                .matches(UUID_PATTERN);

        ArgumentCaptor<MediaAsset> assetCaptor = ArgumentCaptor.forClass(MediaAsset.class);
        verify(mediaAssetRepository).save(assetCaptor.capture());
        MediaAsset asset = assetCaptor.getValue();
        assertThat(asset.getStorageKey()).isEqualTo(keyCaptor.getValue());
        assertThat(asset.getLesson().getId()).isEqualTo(LESSON_ID);
        assertThat(asset.getCreatedBy()).isEqualTo(USER_ID);
    }

    @Test
    @DisplayName("Типы FILE и VIDEO проходят валидацию по расширению и magic")
    void fileAndVideoUploadSucceeds() {
        when(lessonRepository.findByIdAndIsDeletedFalse(LESSON_ID)).thenReturn(Optional.of(lesson()));
        mockSaveAndResponse();

        MediaAssetResponse file = service.upload(LESSON_ID,
                new MockMultipartFile("file", "notes.pdf", "application/pdf", pdfBytes()), USER_ID);
        assertThat(file.getAssetType()).isEqualTo(AssetType.FILE);
        assertThat(file.getMimeType()).isEqualTo("application/pdf");

        MediaAssetResponse video = service.upload(LESSON_ID,
                new MockMultipartFile("file", "clip.webm", "video/webm", webmBytes()), USER_ID);
        assertThat(video.getAssetType()).isEqualTo(AssetType.VIDEO);
        assertThat(video.getMimeType()).isEqualTo("video/webm");
    }

    @Test
    @DisplayName("Пустой файл → BusinessException")
    void emptyFileRejected() {
        assertThatThrownBy(() -> service.upload(LESSON_ID,
                new MockMultipartFile("file", "a.png", "image/png", new byte[0]), USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("empty");
    }

    @Test
    @DisplayName("Лимит IMAGE: под лимитом проходит, при превышении → BusinessException")
    void imageSizeLimitEnforced() {
        mediaProperties.setImageMaxBytes(PNG_HEADER_LENGTH + 8L);
        when(lessonRepository.findByIdAndIsDeletedFalse(LESSON_ID)).thenReturn(Optional.of(lesson()));
        mockSaveAndResponse();

        byte[] boundary = pngBytes("12345678");                       // ровно на границе
        MediaAssetResponse ok = service.upload(LESSON_ID,
                new MockMultipartFile("file", "ok.png", "image/png", boundary), USER_ID);
        assertThat(ok.getSizeBytes()).isEqualTo(PNG_HEADER_LENGTH + 8L);

        byte[] tooBig = pngBytes("123456789");                       // на байт больше
        assertThatThrownBy(() -> service.upload(LESSON_ID,
                new MockMultipartFile("file", "big.png", "image/png", tooBig), USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("exceeds the limit");
    }

    @Test
    @DisplayName("Огромный PDF (документ-лимит 50MB) не может заполнить память теста")
    void oversizedFileRejectedByPolicy() {
        mediaProperties.setFileMaxBytes(16);
        when(lessonRepository.findByIdAndIsDeletedFalse(LESSON_ID)).thenReturn(Optional.of(lesson()));

        byte[] big = new byte[17];                                    // > 16 байт лимита
        System.arraycopy(pdfBytes(), 0, big, 0, 7);
        assertThatThrownBy(() -> service.upload(LESSON_ID,
                new MockMultipartFile("file", "big.pdf", "application/pdf", big), USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("exceeds the limit");
    }

    @Test
    @DisplayName("Неизвестное расширение → BusinessException (extension allowlist)")
    void disallowedExtensionRejected() {
        when(lessonRepository.findByIdAndIsDeletedFalse(LESSON_ID)).thenReturn(Optional.of(lesson()));

        for (String evil : new String[]{"evil.exe", "payload.js", "x.sh", "ph", "a.rb"}) {
            assertThatThrownBy(() -> service.upload(LESSON_ID,
                            new MockMultipartFile("file", evil, "application/octet-stream", pdfBytes()), USER_ID))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("extension is not allowed");
        }
    }

    @Test
    @DisplayName("Fake MIME: PNG magic под PDF-расширением отклоняется")
    void fakeMimeRejected() {
        when(lessonRepository.findByIdAndIsDeletedFalse(LESSON_ID)).thenReturn(Optional.of(lesson()));

        assertThatThrownBy(() -> service.upload(LESSON_ID,
                new MockMultipartFile("file", "photo.pdf", "application/pdf", pngBytes("x")), USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("does not match");
    }

    @Test
    @DisplayName("sanitizeFilename: пути, спецсимволы, длина, дефолт")
    void sanitizeFilename() {
        // пути
        assertThat(MediaUploadService.sanitizeFilename("C:\\fakepath\\report.pdf")).isEqualTo("report.pdf");
        assertThat(MediaUploadService.sanitizeFilename("/etc/passwd")).isEqualTo("passwd");
        assertThat(MediaUploadService.sanitizeFilename("../../etc/secret.pem")).isEqualTo("secret.pem");
        // спецсимволы
        assertThat(MediaUploadService.sanitizeFilename("a<b>c|d?e.jpg")).isEqualTo("a_b_c_d_e.jpg");
        // Юникод сохраняется
        assertThat(MediaUploadService.sanitizeFilename("презентация 2026.pdf")).isEqualTo("презентация 2026.pdf");
        // null/blank
        assertThat(MediaUploadService.sanitizeFilename(null)).isEqualTo("file");
        assertThat(MediaUploadService.sanitizeFilename("   ")).isEqualTo("file");
        // длина > 250 обрезается
        String longName = "x".repeat(300) + ".png";
        assertThat(MediaUploadService.sanitizeFilename(longName)).hasSize(250);
    }

    @Test
    @DisplayName("storage.save бросает IOException → BusinessException")
    void storageFailureSurfacesBusinessException() throws IOException {
        when(lessonRepository.findByIdAndIsDeletedFalse(LESSON_ID)).thenReturn(Optional.of(lesson()));
        doThrow(new IOException("disk full")).when(mediaStorage).save(any(String.class), any(InputStream.class));

        assertThatThrownBy(() -> service.upload(LESSON_ID,
                new MockMultipartFile("file", "a.png", "image/png", pngBytes("x")), USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("store");
    }

    @Test
    @DisplayName("Несуществующий урок → NotFoundException")
    void missingLessonRejected() {
        when(lessonRepository.findByIdAndIsDeletedFalse(LESSON_ID)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.upload(LESSON_ID,
                        new MockMultipartFile("file", "a.png", "image/png", pngBytes("x")), USER_ID))
                .isInstanceOf(NotFoundException.class);
    }

    @Test
    @DisplayName("Хэш считается по всему содержимому (не только по голове файла)")
    void sha256IsOfWholeStream() {
        byte[] content = pngBytes("stream-body");
        when(lessonRepository.findByIdAndIsDeletedFalse(LESSON_ID)).thenReturn(Optional.of(lesson()));
        mockSaveAndResponse();

        MediaAssetResponse response = service.upload(LESSON_ID,
                new MockMultipartFile("file", "a.png", "image/png", content), USER_ID);
        assertThat(response.getSha256()).isEqualTo(sha256Hex(content));
    }

    // ── EPUB ───────────────────────────────────────────────────────────

    @Test
    @DisplayName("Валидный EPUB сохраняется как FILE с MIME application/epub+zip")
    void validEpubUploadSucceeds() {
        byte[] content = epubBytes();
        when(lessonRepository.findByIdAndIsDeletedFalse(LESSON_ID)).thenReturn(Optional.of(lesson()));
        mockSaveAndResponse();

        MediaAssetResponse response = service.upload(LESSON_ID,
                new MockMultipartFile("file", "book.epub", "application/epub+zip", content), USER_ID);

        assertThat(response.getAssetType()).isEqualTo(AssetType.FILE);
        assertThat(response.getMimeType()).isEqualTo("application/epub+zip");
        assertThat(response.getOriginalName()).isEqualTo("book.epub");
    }

    @Test
    @DisplayName("ZIP без OCF-структуры под видом EPUB отклоняется")
    void zipWithoutEpubStructureRejected() {
        byte[] content = zipBytes("notes.txt", "plain text, not a book");
        when(lessonRepository.findByIdAndIsDeletedFalse(LESSON_ID)).thenReturn(Optional.of(lesson()));

        assertThatThrownBy(() -> service.upload(LESSON_ID,
                new MockMultipartFile("file", "fake.epub", "application/epub+zip", content), USER_ID))
                .isInstanceOf(BusinessException.class);
    }

    @Test
    @DisplayName("PDF-содержимое под EPUB-расширением отклоняется (magic mismatch)")
    void pdfContentAsEpubRejected() {
        when(lessonRepository.findByIdAndIsDeletedFalse(LESSON_ID)).thenReturn(Optional.of(lesson()));

        assertThatThrownBy(() -> service.upload(LESSON_ID,
                new MockMultipartFile("file", "fake.epub", "application/epub+zip", pdfBytes()), USER_ID))
                .isInstanceOf(BusinessException.class);
    }

    // ── helpers ──────────────────────────────────────────────────────────

    private static Lesson lesson() {
        Lesson lesson = new Lesson(null, "L1", 1, USER_ID);
        org.springframework.test.util.ReflectionTestUtils.setField(lesson, "id", LESSON_ID);
        return lesson;
    }

    private static final int PNG_HEADER_LENGTH = 8;

    private static byte[] pngBytes(String payload) {
        return pngBytes(payload.getBytes(StandardCharsets.UTF_8));
    }

    private static byte[] pngBytes(byte[]... parts) {
        byte[] result = new byte[]{(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A};
        for (byte[] part : parts) {
            byte[] merged = new byte[result.length + part.length];
            System.arraycopy(result, 0, merged, 0, result.length);
            System.arraycopy(part, 0, merged, result.length, part.length);
            result = merged;
        }
        return result;
    }

    private static byte[] pdfBytes() {
        return new byte[]{0x25, 0x50, 0x44, 0x46, 0x2D, 0x31, 0x2E};
    }

    private static byte[] webmBytes() {
        return new byte[]{0x1A, 0x45, (byte) 0xDF, (byte) 0xA3, 0x01, 0x00};
    }

    /** Минимальный корректный EPUB: mimetype первым, container.xml, OPF. */
    private static byte[] epubBytes() {
        return zipBytes(
                "mimetype", "application/epub+zip",
                "META-INF/container.xml",
                "<?xml version=\"1.0\"?><container version=\"1.0\" "
                        + "xmlns=\"urn:oasis:names:tc:opendocument:xmlns:container\">"
                        + "<rootfiles><rootfile full-path=\"OEBPS/content.opf\" "
                        + "media-type=\"application/oebps-package+xml\"/></rootfiles></container>",
                "OEBPS/content.opf",
                "<?xml version=\"1.0\"?><package xmlns=\"http://www.idpf.org/2007/opf\" version=\"3.0\"></package>");
    }

    private static byte[] zipBytes(String... nameAndContent) {
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            try (ZipOutputStream zip = new ZipOutputStream(out, StandardCharsets.UTF_8)) {
                for (int i = 0; i + 1 < nameAndContent.length; i += 2) {
                    zip.putNextEntry(new ZipEntry(nameAndContent[i]));
                    zip.write(nameAndContent[i + 1].getBytes(StandardCharsets.UTF_8));
                    zip.closeEntry();
                }
            }
            return out.toByteArray();
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }

    private static String sha256Hex(byte[] content) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(content));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}