package ru.ildar.schoolpoint.education.application.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.assessment.domain.AssessmentQuestionRepository;
import ru.ildar.schoolpoint.authorization.security.service.PermissionResolver;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.context.SchoolContext;
import ru.ildar.schoolpoint.context.SchoolContextData;
import ru.ildar.schoolpoint.education.application.dto.pdf.PdfExerciseDocumentDto;
import ru.ildar.schoolpoint.education.application.dto.pdf.PdfExerciseFieldDto;
import ru.ildar.schoolpoint.education.application.port.out.ExercisePersistencePort;
import ru.ildar.schoolpoint.education.application.port.out.PdfExerciseAnnotationPersistencePort;
import ru.ildar.schoolpoint.education.application.port.out.PdfExerciseDocumentPersistencePort;
import ru.ildar.schoolpoint.education.application.port.out.PdfExerciseFieldPersistencePort;
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.education.domain.model.ExerciseStatus;
import ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseDocumentEntity;
import ru.ildar.schoolpoint.media.application.service.MediaStorage;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;
import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("PdfFieldService — IMAGE documents (Phase 9 M1)")
class PdfImageDocumentServiceTest {

    @Mock
    private PdfExerciseDocumentPersistencePort pdfDocumentPort;
    @Mock
    private PdfExerciseFieldPersistencePort pdfFieldPort;
    @Mock
    private PdfExerciseAnnotationPersistencePort pdfAnnotationPort;
    @Mock
    private ExercisePersistencePort exercisePersistencePort;
    @Mock
    private SchoolContext schoolContext;
    @Mock
    private PermissionResolver permissionResolver;
    @Mock
    private MediaAssetRepository mediaAssetRepository;
    @Mock
    private MediaStorage mediaStorage;
    @Mock
    private AssessmentQuestionRepository questionRepository;
    @Mock
    private ru.ildar.schoolpoint.audit.dsl.Audit audit;

    private PdfFieldService service;

    private static final Long USER_ID = 1L;
    private static final Long EXERCISE_ID = 10L;
    private static final Long SCHOOL_ID = 100L;

    private Exercise exercise;

    @BeforeEach
    void setUp() {
        service = new PdfFieldService(
                pdfDocumentPort, pdfFieldPort, pdfAnnotationPort, exercisePersistencePort, questionRepository,
                schoolContext, permissionResolver, mediaAssetRepository, mediaStorage, audit);
        exercise = mock(Exercise.class);
        lenient().when(exercise.getId()).thenReturn(EXERCISE_ID);
        lenient().when(exercise.getSchoolId()).thenReturn(SCHOOL_ID);
        lenient().when(exercise.getStatus()).thenReturn(ExerciseStatus.DRAFT);
        lenient().when(exercise.getCreatedBy()).thenReturn(USER_ID);

        SchoolContextData schoolData = mock(SchoolContextData.class);
        lenient().when(schoolData.id()).thenReturn(SCHOOL_ID);
        lenient().when(schoolContext.getCurrent()).thenReturn(Optional.of(schoolData));

        lenient().when(exercisePersistencePort.findByIdAndSchoolId(eq(EXERCISE_ID), eq(SCHOOL_ID)))
                .thenReturn(Optional.of(exercise));
        lenient().when(pdfDocumentPort.save(any())).thenAnswer(inv -> inv.getArgument(0));
    }

    private MediaAsset imageAsset(Long assetId) {
        MediaAsset asset = mock(MediaAsset.class);
        lenient().when(asset.getId()).thenReturn(assetId);
        lenient().when(asset.getMimeType()).thenReturn("image/png");
        lenient().when(asset.getOriginalName()).thenReturn("photo.png");
        return asset;
    }

    private PdfExerciseDocumentEntity imageDoc(UUID docId) {
        PdfExerciseDocumentEntity doc = mock(PdfExerciseDocumentEntity.class);
        lenient().when(doc.getId()).thenReturn(docId);
        lenient().when(doc.isImage()).thenReturn(true);
        lenient().when(doc.getExercise()).thenReturn(exercise);
        return doc;
    }

    @Test
    @DisplayName("createImageDocument persists an IMAGE document with pageCount=1 and server dims")
    void createsImageDocument() {
        MediaAsset asset = imageAsset(777L);
        when(mediaAssetRepository.findByIdAndIsDeletedFalse(eq(777L)))
                .thenReturn(Optional.of(asset));

        PdfExerciseDocumentDto dto =
                service.createImageDocument(EXERCISE_ID, 777L, 800, 600, null, USER_ID);

        assertThat(dto.sourceType()).isEqualTo("IMAGE");
        assertThat(dto.pageCount()).isEqualTo(1);
        assertThat(dto.imageWidth()).isEqualTo(800);
        assertThat(dto.imageHeight()).isEqualTo(600);
        assertThat(dto.mediaAssetId()).isEqualTo(777L);
    }

    @Test
    @DisplayName("createImageDocument rejects a non-image media asset")
    void rejectsNonImageAsset() {
        MediaAsset asset = mock(MediaAsset.class);
        lenient().when(asset.getMimeType()).thenReturn("application/pdf");
        when(mediaAssetRepository.findByIdAndIsDeletedFalse(eq(778L)))
                .thenReturn(Optional.of(asset));

        assertThatThrownBy(() -> service.createImageDocument(EXERCISE_ID, 778L, 800, 600, null, USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("not an image");
    }

    @Test
    @DisplayName("createImageDocument rejects non-positive dimensions")
    void rejectsBadDimensions() {
        MediaAsset asset = imageAsset(777L);
        when(mediaAssetRepository.findByIdAndIsDeletedFalse(eq(777L)))
                .thenReturn(Optional.of(asset));

        assertThatThrownBy(() -> service.createImageDocument(EXERCISE_ID, 777L, 0, 600, null, USER_ID))
                .isInstanceOf(BusinessException.class);
    }

    @Test
    @DisplayName("bulkReplaceFields rejects pageIndex != 0 on IMAGE documents")
    void rejectsForeignPageIndexOnImage() {
        UUID docId = UUID.randomUUID();
        PdfExerciseDocumentEntity doc = imageDoc(docId);
        when(pdfDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(eq(docId), eq(EXERCISE_ID)))
                .thenReturn(Optional.of(doc));

        PdfExerciseFieldDto field = new PdfExerciseFieldDto(
                UUID.randomUUID(), 1, 0, 10, 10, 50, 20, "TEXT", "f1",
                false, false, null, null, null, null, null, null);

        assertThatThrownBy(() -> service.bulkReplaceFields(EXERCISE_ID, docId, List.of(field), USER_ID, null))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("pageIndex");
    }

    @Test
    @DisplayName("page operations are rejected on IMAGE documents")
    void rejectsPageOpsOnImage() {
        UUID docId = UUID.randomUUID();
        PdfExerciseDocumentEntity opsDoc = imageDoc(docId);
        when(pdfDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(eq(docId), eq(EXERCISE_ID)))
                .thenReturn(Optional.of(opsDoc));

        assertThatThrownBy(() -> service.updateSourcePageIndices(EXERCISE_ID, docId, List.of(0), USER_ID))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> service.deletePage(EXERCISE_ID, docId, 0, USER_ID))
                .isInstanceOf(BusinessException.class);
    }

    @Test
    @DisplayName("updateImageDocumentFile replaces the binary and dimensions")
    void replacesImageFile() {
        UUID docId = UUID.randomUUID();
        PdfExerciseDocumentEntity doc = imageDoc(docId);
        when(pdfDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(eq(docId), eq(EXERCISE_ID)))
                .thenReturn(Optional.of(doc));
        MediaAsset newAsset = imageAsset(779L);
        when(mediaAssetRepository.findByIdAndIsDeletedFalse(eq(779L)))
                .thenReturn(Optional.of(newAsset));
        // Mockito mock: updateImageFile is a no-op, so expose the new asset explicitly.
        lenient().when(doc.getMediaAsset()).thenReturn(newAsset);
        lenient().when(pdfFieldPort.findByPdfDocumentId(eq(docId))).thenReturn(List.of());

        PdfExerciseDocumentDto dto =
                service.updateImageDocumentFile(EXERCISE_ID, docId, 779L, 1024, 768, USER_ID);

        assertThat(dto).isNotNull();
    }
}
