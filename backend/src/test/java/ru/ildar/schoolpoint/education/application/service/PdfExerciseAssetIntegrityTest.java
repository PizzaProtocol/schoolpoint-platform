package ru.ildar.schoolpoint.education.application.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.context.SchoolContext;
import ru.ildar.schoolpoint.context.SchoolContextData;
import ru.ildar.schoolpoint.authorization.security.service.PermissionResolver;
import ru.ildar.schoolpoint.education.application.port.out.ExercisePersistencePort;
import ru.ildar.schoolpoint.education.application.port.out.PdfExerciseAnnotationPersistencePort;
import ru.ildar.schoolpoint.education.application.port.out.PdfExerciseDocumentPersistencePort;
import ru.ildar.schoolpoint.education.application.port.out.PdfExerciseFieldPersistencePort;
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.education.domain.model.ExerciseStatus;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseDocumentEntity;
import ru.ildar.schoolpoint.assessment.domain.AssessmentQuestionRepository;
import ru.ildar.schoolpoint.media.domain.model.AssetType;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;
import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetRepository;
import ru.ildar.schoolpoint.media.application.service.MediaStorage;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("PdfFieldService: Exercise Asset Reference Integrity (Phase 5.6)")
class PdfExerciseAssetIntegrityTest {

    private static final Long USER_ID = 1L;
    private static final Long EXERCISE_ID = 10L;
    private static final Long SCHOOL_ID = 100L;
    private static final Long LESSON_ID = 200L;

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

    private PdfFieldService service;
    private Exercise exercise;

    @BeforeEach
    void setUp() {
        service = new PdfFieldService(
                pdfDocumentPort, pdfFieldPort, pdfAnnotationPort, exercisePersistencePort, questionRepository,
                schoolContext, permissionResolver, mediaAssetRepository, mediaStorage);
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
        lenient().when(pdfDocumentPort.save(any(PdfExerciseDocumentEntity.class)))
                .thenAnswer(inv -> inv.getArgument(0));
        lenient().when(pdfFieldPort.findByPdfDocumentId(any())).thenReturn(List.of());
        lenient().when(pdfFieldPort.findByPdfDocumentId(any())).thenReturn(List.of());
    }

    private static MediaAsset lessonLessAsset(Long id, AssetType type, String key) {
        MediaAsset asset = mock(MediaAsset.class);
        lenient().when(asset.getId()).thenReturn(id);
        lenient().when(asset.getAssetType()).thenReturn(type);
        lenient().when(asset.getLesson()).thenReturn(null);
        lenient().when(asset.getOriginalName()).thenReturn("file");
        lenient().when(asset.getStorageKey()).thenReturn(key);
        return asset;
    }

    private static MediaAsset lessonBoundAsset(Long id, AssetType type, String key) {
        Lesson lesson = mock(Lesson.class);
        lenient().when(lesson.getId()).thenReturn(LESSON_ID);
        MediaAsset asset = mock(MediaAsset.class);
        lenient().when(asset.getId()).thenReturn(id);
        lenient().when(asset.getAssetType()).thenReturn(type);
        lenient().when(asset.getLesson()).thenReturn(lesson);
        lenient().when(asset.getOriginalName()).thenReturn("file");
        lenient().when(asset.getStorageKey()).thenReturn(key);
        return asset;
    }

    // ── PDF create ────────────────────────────────────────────────────

    @Test
    @DisplayName("PDF create: lesson-less FILE принят")
    void pdfCreateAcceptsFileAsset() {
        MediaAsset asset101 = lessonLessAsset(101L, AssetType.FILE,
                "11111111-1111-4111-8111-111111111111");
        when(mediaAssetRepository.findByIdAndIsDeletedFalse(eq(101L)))
                .thenReturn(Optional.of(asset101));

        assertThat(service.createDocument(EXERCISE_ID, 101L, 3, List.of(), USER_ID).mediaAssetId())
                .isEqualTo(101L);
    }

    @Test
    @DisplayName("PDF create: IMAGE отклонён")
    void pdfCreateRejectsImageAsset() {
        MediaAsset asset102 = lessonLessAsset(102L, AssetType.IMAGE,
                "22222222-2222-4222-8222-222222222222");
        when(mediaAssetRepository.findByIdAndIsDeletedFalse(eq(102L)))
                .thenReturn(Optional.of(asset102));

        assertThatThrownBy(() -> service.createDocument(EXERCISE_ID, 102L, 3, List.of(), USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("IMAGE")
                .hasMessageContaining("PDF")
                .hasMessageContaining("FILE");
        verify(pdfDocumentPort, never()).save(any(PdfExerciseDocumentEntity.class));
    }

    @Test
    @DisplayName("PDF create: AUDIO отклонён")
    void pdfCreateRejectsAudioAsset() {
        MediaAsset asset103 = lessonLessAsset(103L, AssetType.AUDIO,
                "33333333-3333-4333-8333-333333333333");
        when(mediaAssetRepository.findByIdAndIsDeletedFalse(eq(103L)))
                .thenReturn(Optional.of(asset103));

        assertThatThrownBy(() -> service.createDocument(EXERCISE_ID, 103L, 3, List.of(), USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("AUDIO");
        verify(pdfDocumentPort, never()).save(any(PdfExerciseDocumentEntity.class));
    }

    @Test
    @DisplayName("PDF create: VIDEO отклонён")
    void pdfCreateRejectsVideoAsset() {
        MediaAsset asset104 = lessonLessAsset(104L, AssetType.VIDEO,
                "44444444-4444-4333-8433-444444444444");
        when(mediaAssetRepository.findByIdAndIsDeletedFalse(eq(104L)))
                .thenReturn(Optional.of(asset104));

        assertThatThrownBy(() -> service.createDocument(EXERCISE_ID, 104L, 3, List.of(), USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("VIDEO");
        verify(pdfDocumentPort, never()).save(any(PdfExerciseDocumentEntity.class));
    }

    @Test
    @DisplayName("PDF create: несуществующий asset → NotFoundException")
    void pdfCreateRejectsUnknownAsset() {
        when(mediaAssetRepository.findByIdAndIsDeletedFalse(eq(999L))).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.createDocument(EXERCISE_ID, 999L, 3, List.of(), USER_ID))
                .isInstanceOf(NotFoundException.class);
        verify(pdfDocumentPort, never()).save(any(PdfExerciseDocumentEntity.class));
    }

    @Test
    @DisplayName("PDF create: Lesson-bound FILE отклонён (Option A)")
    void pdfCreateRejectsLessonBoundAsset() {
        MediaAsset asset105 = lessonBoundAsset(105L, AssetType.FILE,
                "55555555-5555-4533-8533-555555555555");
        when(mediaAssetRepository.findByIdAndIsDeletedFalse(eq(105L)))
                .thenReturn(Optional.of(asset105));

        assertThatThrownBy(() -> service.createDocument(EXERCISE_ID, 105L, 3, List.of(), USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("owned by a lesson");
        verify(pdfDocumentPort, never()).save(any(PdfExerciseDocumentEntity.class));
    }

    // ── IMAGE create ──────────────────────────────────────────────────

    @Test
    @DisplayName("IMAGE create: lesson-less IMAGE принят (AssetType первичен, MIME — второй рубеж)")
    void imageCreateAcceptsImageAsset() {
        MediaAsset asset = lessonLessAsset(201L, AssetType.IMAGE,
                "66666666-6666-4633-8633-666666666666");
        when(asset.getMimeType()).thenReturn("image/png");
        when(mediaAssetRepository.findByIdAndIsDeletedFalse(eq(201L)))
                .thenReturn(Optional.of(asset));

        assertThat(service.createImageDocument(EXERCISE_ID, 201L, 800, 600, null, USER_ID).mediaAssetId())
                .isEqualTo(201L);
    }

    @Test
    @DisplayName("IMAGE create: FILE отклонён по AssetType (до MIME-проверки)")
    void imageCreateRejectsFileAsset() {
        MediaAsset asset202 = lessonLessAsset(202L, AssetType.FILE,
                "77777777-7777-4733-8733-777777777777");
        when(mediaAssetRepository.findByIdAndIsDeletedFalse(eq(202L)))
                .thenReturn(Optional.of(asset202));

        assertThatThrownBy(() -> service.createImageDocument(EXERCISE_ID, 202L, 800, 600, null, USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("FILE")
                .hasMessageContaining("IMAGE");
        verify(pdfDocumentPort, never()).save(any(PdfExerciseDocumentEntity.class));
    }

    @Test
    @DisplayName("IMAGE create: AUDIO и VIDEO отклонены")
    void imageCreateRejectsAudioAndVideoAssets() {
        MediaAsset asset203 = lessonLessAsset(203L, AssetType.AUDIO,
                "88888888-8888-4833-8833-888888888888");
        MediaAsset asset204 = lessonLessAsset(204L, AssetType.VIDEO,
                "99999999-9999-4933-8933-999999999999");
        when(mediaAssetRepository.findByIdAndIsDeletedFalse(eq(203L)))
                .thenReturn(Optional.of(asset203));
        when(mediaAssetRepository.findByIdAndIsDeletedFalse(eq(204L)))
                .thenReturn(Optional.of(asset204));

        assertThatThrownBy(() -> service.createImageDocument(EXERCISE_ID, 203L, 800, 600, null, USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("AUDIO");
        assertThatThrownBy(() -> service.createImageDocument(EXERCISE_ID, 204L, 800, 600, null, USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("VIDEO");
    }

    @Test
    @DisplayName("IMAGE create: Lesson-bound IMAGE отклонён (Option A)")
    void imageCreateRejectsLessonBoundAsset() {
        MediaAsset asset205 = lessonBoundAsset(205L, AssetType.IMAGE,
                "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
        when(mediaAssetRepository.findByIdAndIsDeletedFalse(eq(205L)))
                .thenReturn(Optional.of(asset205));

        assertThatThrownBy(() -> service.createImageDocument(EXERCISE_ID, 205L, 800, 600, null, USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("owned by a lesson");
        verify(pdfDocumentPort, never()).save(any(PdfExerciseDocumentEntity.class));
    }

    // ── Replace ───────────────────────────────────────────────────────

    @Test
    @DisplayName("PDF replace: невалидный asset не персистится")
    void pdfReplaceInvalidNotPersisted() {
        UUID documentId = UUID.randomUUID();
        PdfExerciseDocumentEntity document = new PdfExerciseDocumentEntity(
                exercise,
                lessonLessAsset(301L, AssetType.FILE, "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"),
                3, USER_ID);
        when(pdfDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(eq(documentId), eq(EXERCISE_ID)))
                .thenReturn(Optional.of(document));
        MediaAsset asset302 = lessonLessAsset(302L, AssetType.AUDIO,
                "cccccccc-cccc-4ccc-8ccc-cccccccccccc");
        when(mediaAssetRepository.findByIdAndIsDeletedFalse(eq(302L)))
                .thenReturn(Optional.of(asset302));

        assertThatThrownBy(() -> service.updateDocumentFile(
                        EXERCISE_ID, documentId, 302L, 3, List.of(), USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("AUDIO");
        verify(pdfDocumentPort, never()).save(any(PdfExerciseDocumentEntity.class));
    }

    @Test
    @DisplayName("PDF replace: валидный FILE сохраняется как раньше")
    void pdfReplaceValidUnchanged() {
        UUID documentId = UUID.randomUUID();
        PdfExerciseDocumentEntity document = new PdfExerciseDocumentEntity(
                exercise,
                lessonLessAsset(301L, AssetType.FILE, "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"),
                3, USER_ID);
        when(pdfDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(eq(documentId), eq(EXERCISE_ID)))
                .thenReturn(Optional.of(document));
        MediaAsset asset303 = lessonLessAsset(303L, AssetType.FILE,
                "dddddddd-dddd-4ddd-8ddd-dddddddddddd");
        when(mediaAssetRepository.findByIdAndIsDeletedFalse(eq(303L)))
                .thenReturn(Optional.of(asset303));

        service.updateDocumentFile(EXERCISE_ID, documentId, 303L, 5, List.of(), USER_ID);

        verify(pdfDocumentPort).save(any(PdfExerciseDocumentEntity.class));
    }
}
