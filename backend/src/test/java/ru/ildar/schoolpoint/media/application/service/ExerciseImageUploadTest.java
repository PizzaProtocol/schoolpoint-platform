package ru.ildar.schoolpoint.media.application.service;

import ru.ildar.schoolpoint.audit.dsl.Audit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockMultipartFile;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;
import ru.ildar.schoolpoint.media.config.MediaProperties;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;
import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetRepository;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("MediaUploadService.uploadExerciseImage — Phase 9 M1")
class ExerciseImageUploadTest {

    private static final Long USER_ID = 1L;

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

    private static byte[] pngBytes(int width, int height) throws Exception {
        BufferedImage img = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(img, "png", out);
        return out.toByteArray();
    }

    @Test
    @DisplayName("PNG upload stores the asset and returns server-side dimensions")
    void uploadsPngWithServerDimensions() throws Exception {
        MockMultipartFile file = new MockMultipartFile(
                "file", "photo.png", "image/png", pngBytes(12, 7));

        MediaUploadService.ExerciseImageUpload result = service.uploadExerciseImage(file, USER_ID);

        assertThat(result.width()).isEqualTo(12);
        assertThat(result.height()).isEqualTo(7);
        assertThat(result.asset().getMimeType()).isEqualTo("image/png");
    }

    @Test
    @DisplayName("GIF is rejected for exercise images (PNG/JPEG/WebP only)")
    void rejectsGif() throws Exception {
        MockMultipartFile file = new MockMultipartFile(
                "file", "anim.gif", "image/gif", pngBytes(4, 4));

        assertThatThrownBy(() -> service.uploadExerciseImage(file, USER_ID))
                .isInstanceOf(BusinessException.class);
    }

    @Test
    @DisplayName("Extension/content mismatch is rejected (text bytes named .png)")
    void rejectsMagicMismatch() {
        MockMultipartFile file = new MockMultipartFile(
                "file", "fake.png", "image/png", "hello world".getBytes());

        assertThatThrownBy(() -> service.uploadExerciseImage(file, USER_ID))
                .isInstanceOf(BusinessException.class);
    }

    @Test
    @DisplayName("Oversize image is rejected by the IMAGE limit")
    void rejectsOversize() throws Exception {
        mediaProperties.setImageMaxBytes(10L);
        MockMultipartFile file = new MockMultipartFile(
                "file", "big.png", "image/png", pngBytes(12, 7));

        assertThatThrownBy(() -> service.uploadExerciseImage(file, USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("exceeds the limit");
    }
}
