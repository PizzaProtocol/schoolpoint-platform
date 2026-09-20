package ru.ildar.schoolpoint.education.application.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.authorization.exception.AccessDeniedException;
import ru.ildar.schoolpoint.authorization.security.service.PermissionResolver;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.context.SchoolContext;
import ru.ildar.schoolpoint.context.SchoolContextData;
import ru.ildar.schoolpoint.education.application.dto.pdf.PdfExerciseDocumentDto;
import ru.ildar.schoolpoint.education.application.dto.pdf.PdfExerciseFieldDto;
import ru.ildar.schoolpoint.education.application.port.out.ExercisePersistencePort;
import ru.ildar.schoolpoint.education.application.port.out.PdfExerciseDocumentPersistencePort;
import ru.ildar.schoolpoint.education.application.port.out.PdfExerciseFieldPersistencePort;
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.education.domain.model.ExerciseStatus;
import ru.ildar.schoolpoint.education.domain.model.ExerciseType;
import ru.ildar.schoolpoint.assessment.domain.AssessmentQuestionRepository;
import ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseDocumentEntity;
import ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseFieldEntity;
import ru.ildar.schoolpoint.media.application.service.MediaStorage;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;
import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetRepository;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("PdfFieldService — Page deletion")
class PdfFieldServiceTest {

    @Mock
    private PdfExerciseDocumentPersistencePort pdfDocumentPort;
    @Mock
    private PdfExerciseFieldPersistencePort pdfFieldPort;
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

    private static final Long USER_ID = 1L;
    private static final Long EXERCISE_ID = 10L;
    private static final Long SCHOOL_ID = 100L;

    private Exercise exercise;
    private SchoolContextData schoolData;

    @BeforeEach
    void setUp() {
        service = new PdfFieldService(
                pdfDocumentPort, pdfFieldPort, exercisePersistencePort, questionRepository,
                schoolContext, permissionResolver, mediaAssetRepository, mediaStorage);
        exercise = mock(Exercise.class);
        lenient().when(exercise.getId()).thenReturn(EXERCISE_ID);
        lenient().when(exercise.getSchoolId()).thenReturn(SCHOOL_ID);
        lenient().when(exercise.getStatus()).thenReturn(ExerciseStatus.DRAFT);
        lenient().when(exercise.getCreatedBy()).thenReturn(USER_ID);

        schoolData = mock(SchoolContextData.class);
        lenient().when(schoolData.id()).thenReturn(SCHOOL_ID);
        lenient().when(schoolContext.getCurrent()).thenReturn(Optional.of(schoolData));
    }

    private void stubAuthorizeForEdit() {
        when(exercisePersistencePort.findByIdAndSchoolId(eq(EXERCISE_ID), eq(SCHOOL_ID)))
                .thenReturn(Optional.of(exercise));
    }

    private void stubAuthorizeForRead() {
        when(exercisePersistencePort.findByIdAndSchoolIdVisible(eq(EXERCISE_ID), eq(SCHOOL_ID), eq(USER_ID)))
                .thenReturn(Optional.of(exercise));
    }

    private PdfExerciseDocumentEntity mockDocument(UUID docId, int pageCount, List<Integer> sourcePageIndices) {
        PdfExerciseDocumentEntity doc = mock(PdfExerciseDocumentEntity.class);
        lenient().when(doc.getId()).thenReturn(docId);
        lenient().when(doc.getPageCount()).thenReturn(pageCount);
        lenient().when(doc.getExercise()).thenReturn(exercise);
        lenient().when(doc.getTitle()).thenReturn("Test PDF");
        lenient().when(doc.getEffectiveTitle()).thenReturn("Test PDF");

        MediaAsset asset = mock(MediaAsset.class);
        lenient().when(asset.getId()).thenReturn(999L);
        lenient().when(asset.getOriginalName()).thenReturn("Test PDF");
        lenient().when(doc.getMediaAsset()).thenReturn(asset);

        // Track sourcePageIndices state through set/get
        final List<Integer>[] trackedIndices = new List[]{sourcePageIndices};
        lenient().when(doc.getEffectiveSourcePageIndices()).thenAnswer(inv -> {
            if (trackedIndices[0] != null) {
                return List.copyOf(trackedIndices[0]);
            }
            return java.util.stream.IntStream.range(0, pageCount).boxed().toList();
        });
        lenient().doAnswer(inv -> {
            trackedIndices[0] = inv.getArgument(0);
            return null;
        }).when(doc).setSourcePageIndices(any());

        // Track title
        final String[] trackedTitle = new String[]{"Test PDF"};
        lenient().doAnswer(inv -> {
            trackedTitle[0] = inv.getArgument(0);
            lenient().when(doc.getTitle()).thenReturn(trackedTitle[0]);
            lenient().when(doc.getEffectiveTitle()).thenReturn(trackedTitle[0]);
            return null;
        }).when(doc).updateTitle(any(), any());

        return doc;
    }

    @Nested
    @DisplayName("deletePage")
    class DeletePageTests {

        @Test
        @DisplayName("removes page from source page indices and deletes fields on that page")
        void deletesPageSuccessfully() {
            stubAuthorizeForEdit();
            UUID docId = UUID.randomUUID();
            PdfExerciseDocumentEntity doc = mockDocument(docId, 5, List.of(0, 1, 2, 3, 4));

            when(pdfDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(docId, EXERCISE_ID))
                    .thenReturn(Optional.of(doc));
            when(pdfDocumentPort.save(any())).thenAnswer(inv -> inv.getArgument(0));

            when(pdfFieldPort.findByPdfDocumentId(docId)).thenReturn(List.of());

            PdfExerciseDocumentDto result = service.deletePage(EXERCISE_ID, docId, 1, USER_ID);

            assertThat(result.sourcePageIndices()).containsExactly(0, 2, 3, 4);
            verify(pdfFieldPort).deleteByPdfDocumentIdAndPageIndexIn(docId, List.of(1));
            verify(pdfDocumentPort).save(doc);
        }

        @Test
        @DisplayName("throws when trying to delete the last remaining page")
        void rejectsDeletingLastPage() {
            stubAuthorizeForEdit();
            UUID docId = UUID.randomUUID();
            PdfExerciseDocumentEntity doc = mockDocument(docId, 1, List.of(0));

            when(pdfDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(docId, EXERCISE_ID))
                    .thenReturn(Optional.of(doc));

            assertThatThrownBy(() -> service.deletePage(EXERCISE_ID, docId, 0, USER_ID))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("Cannot delete the last remaining page");
        }

        @Test
        @DisplayName("throws when source page index is not in the exercise")
        void rejectsDeletingNonExistentPage() {
            stubAuthorizeForEdit();
            UUID docId = UUID.randomUUID();
            PdfExerciseDocumentEntity doc = mockDocument(docId, 5, List.of(0, 1, 2, 3, 4));

            when(pdfDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(docId, EXERCISE_ID))
                    .thenReturn(Optional.of(doc));

            assertThatThrownBy(() -> service.deletePage(EXERCISE_ID, docId, 99, USER_ID))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("not part of this exercise");
        }

        @Test
        @DisplayName("backward-compatible: works when sourcePageIndices is null (all pages)")
        void worksWithNullSourcePageIndices() {
            stubAuthorizeForEdit();
            UUID docId = UUID.randomUUID();
            PdfExerciseDocumentEntity doc = mockDocument(docId, 5, null);

            when(pdfDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(docId, EXERCISE_ID))
                    .thenReturn(Optional.of(doc));
            when(pdfDocumentPort.save(any())).thenAnswer(inv -> inv.getArgument(0));
            when(pdfFieldPort.findByPdfDocumentId(docId)).thenReturn(List.of());

            PdfExerciseDocumentDto result = service.deletePage(EXERCISE_ID, docId, 1, USER_ID);

            assertThat(result.sourcePageIndices()).containsExactly(0, 2, 3, 4);
        }

        @Test
        @DisplayName("page count in DTO reflects original PDF page count")
        void pageCountReflectsOriginalPdf() {
            stubAuthorizeForEdit();
            UUID docId = UUID.randomUUID();
            PdfExerciseDocumentEntity doc = mockDocument(docId, 5, List.of(0, 1, 2, 3, 4));

            when(pdfDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(docId, EXERCISE_ID))
                    .thenReturn(Optional.of(doc));
            when(pdfDocumentPort.save(any())).thenAnswer(inv -> inv.getArgument(0));
            when(pdfFieldPort.findByPdfDocumentId(docId)).thenReturn(List.of());

            PdfExerciseDocumentDto result = service.deletePage(EXERCISE_ID, docId, 2, USER_ID);

            assertThat(result.pageCount()).isEqualTo(5);
            assertThat(result.sourcePageIndices()).hasSize(4);
        }

        @Test
        @DisplayName("rejects unauthorized deletion")
        void rejectsUnauthorizedDeletion() {
            Exercise otherExercise = mock(Exercise.class);
            lenient().when(otherExercise.getId()).thenReturn(EXERCISE_ID);
            lenient().when(otherExercise.getSchoolId()).thenReturn(SCHOOL_ID);
            lenient().when(otherExercise.getStatus()).thenReturn(ExerciseStatus.DRAFT);
            lenient().when(otherExercise.getCreatedBy()).thenReturn(2L); // different user

            when(exercisePersistencePort.findByIdAndSchoolId(eq(EXERCISE_ID), eq(SCHOOL_ID)))
                    .thenReturn(Optional.of(otherExercise));

            UUID docId = UUID.randomUUID();

            assertThatThrownBy(() -> service.deletePage(EXERCISE_ID, docId, 0, USER_ID))
                    .isInstanceOf(AccessDeniedException.class);
        }
    }

    @Nested
    @DisplayName("getDocument")
    class GetDocumentTests {

        @Test
        @DisplayName("returns all pages when sourcePageIndices is null")
        void returnsAllPagesWhenIndicesNull() {
            stubAuthorizeForRead();
            UUID docId = UUID.randomUUID();
            PdfExerciseDocumentEntity doc = mockDocument(docId, 5, null);

            when(pdfDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(docId, EXERCISE_ID))
                    .thenReturn(Optional.of(doc));
            when(pdfFieldPort.findByPdfDocumentId(docId)).thenReturn(List.of());

            PdfExerciseDocumentDto result = service.getDocument(EXERCISE_ID, docId, USER_ID);

            assertThat(result.sourcePageIndices()).containsExactly(0, 1, 2, 3, 4);
        }

        @Test
        @DisplayName("returns stored source page indices")
        void returnsStoredIndices() {
            stubAuthorizeForRead();
            UUID docId = UUID.randomUUID();
            PdfExerciseDocumentEntity doc = mockDocument(docId, 5, List.of(0, 2, 3, 4));

            when(pdfDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(docId, EXERCISE_ID))
                    .thenReturn(Optional.of(doc));
            when(pdfFieldPort.findByPdfDocumentId(docId)).thenReturn(List.of());

            PdfExerciseDocumentDto result = service.getDocument(EXERCISE_ID, docId, USER_ID);

            assertThat(result.sourcePageIndices()).containsExactly(0, 2, 3, 4);
        }
    }

    @Nested
    @DisplayName("createDocument")
    class CreateDocumentTests {

        @Test
        @DisplayName("creates document with sourcePageIndices")
        void createsDocumentWithSourcePageIndices() {
            stubAuthorizeForEdit();
            MediaAsset asset = mock(MediaAsset.class);
            lenient().when(asset.getId()).thenReturn(999L);
            when(mediaAssetRepository.findByIdAndIsDeletedFalse(999L)).thenReturn(Optional.of(asset));
            when(pdfDocumentPort.save(any())).thenAnswer(inv -> inv.getArgument(0));

            PdfExerciseDocumentDto result = service.createDocument(
                    EXERCISE_ID, 999L, 5, List.of(0, 2, 3, 4), USER_ID);

            assertThat(result.sourcePageIndices()).containsExactly(0, 2, 3, 4);
            assertThat(result.pageCount()).isEqualTo(5);
        }

        @Test
        @DisplayName("creates document with null sourcePageIndices (all pages)")
        void createsDocumentWithNullSourcePageIndices() {
            stubAuthorizeForEdit();
            MediaAsset asset = mock(MediaAsset.class);
            lenient().when(asset.getId()).thenReturn(999L);
            when(mediaAssetRepository.findByIdAndIsDeletedFalse(999L)).thenReturn(Optional.of(asset));
            when(pdfDocumentPort.save(any())).thenAnswer(inv -> inv.getArgument(0));

            PdfExerciseDocumentDto result = service.createDocument(
                    EXERCISE_ID, 999L, 5, null, USER_ID);

            assertThat(result.sourcePageIndices()).containsExactly(0, 1, 2, 3, 4);
        }

        @Test
        @DisplayName("rejects creation for non-editable exercise")
        void rejectsCreationForNonEditableExercise() {
            Exercise otherExercise = mock(Exercise.class);
            lenient().when(otherExercise.getId()).thenReturn(EXERCISE_ID);
            lenient().when(otherExercise.getSchoolId()).thenReturn(SCHOOL_ID);
            lenient().when(otherExercise.getStatus()).thenReturn(ExerciseStatus.DRAFT);
            lenient().when(otherExercise.getCreatedBy()).thenReturn(2L);

            when(exercisePersistencePort.findByIdAndSchoolId(eq(EXERCISE_ID), eq(SCHOOL_ID)))
                    .thenReturn(Optional.of(otherExercise));

            assertThatThrownBy(() -> service.createDocument(EXERCISE_ID, 999L, 5, null, USER_ID))
                    .isInstanceOf(AccessDeniedException.class);
        }
    }

    @Nested
    @DisplayName("updateSourcePageIndices")
    class UpdateSourcePageIndicesTests {

        @Test
        @DisplayName("updates source page indices and removes fields on deleted pages")
        void updatesIndicesAndRemovesFields() {
            stubAuthorizeForEdit();
            UUID docId = UUID.randomUUID();
            PdfExerciseDocumentEntity doc = mockDocument(docId, 5, List.of(0, 1, 2, 3, 4));

            when(pdfDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(docId, EXERCISE_ID))
                    .thenReturn(Optional.of(doc));
            when(pdfDocumentPort.save(any())).thenAnswer(inv -> inv.getArgument(0));

            // Fields on pages 0, 1, 2
            PdfExerciseFieldDto field0 = mock(PdfExerciseFieldDto.class);
            lenient().when(field0.pageIndex()).thenReturn(0);
            PdfExerciseFieldDto field1 = mock(PdfExerciseFieldDto.class);
            lenient().when(field1.pageIndex()).thenReturn(1);
            PdfExerciseFieldDto field2 = mock(PdfExerciseFieldDto.class);
            lenient().when(field2.pageIndex()).thenReturn(2);

            when(pdfFieldPort.findByPdfDocumentId(docId)).thenReturn(List.of());

            PdfExerciseDocumentDto result = service.updateSourcePageIndices(
                    EXERCISE_ID, docId, List.of(0, 2, 3, 4), USER_ID);

            assertThat(result.sourcePageIndices()).containsExactly(0, 2, 3, 4);
            // Page 1 was removed, so fields on page 1 should be deleted
            verify(pdfFieldPort).deleteByPdfDocumentIdAndPageIndexIn(docId, List.of(1));
        }

        @Test
        @DisplayName("rejects update for non-editable exercise")
        void rejectsUpdateForNonEditableExercise() {
            Exercise otherExercise = mock(Exercise.class);
            lenient().when(otherExercise.getId()).thenReturn(EXERCISE_ID);
            lenient().when(otherExercise.getSchoolId()).thenReturn(SCHOOL_ID);
            lenient().when(otherExercise.getStatus()).thenReturn(ExerciseStatus.DRAFT);
            lenient().when(otherExercise.getCreatedBy()).thenReturn(2L);

            when(exercisePersistencePort.findByIdAndSchoolId(eq(EXERCISE_ID), eq(SCHOOL_ID)))
                    .thenReturn(Optional.of(otherExercise));

            UUID docId = UUID.randomUUID();
            assertThatThrownBy(() -> service.updateSourcePageIndices(
                    EXERCISE_ID, docId, List.of(0, 2, 3, 4), USER_ID))
                    .isInstanceOf(AccessDeniedException.class);
        }

        @Test
        @DisplayName("null materialization: delete first page from null mapping")
        void deleteFirstPageFromNullMapping() {
            stubAuthorizeForEdit();
            UUID docId = UUID.randomUUID();
            PdfExerciseDocumentEntity doc = mockDocument(docId, 5, null);

            when(pdfDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(docId, EXERCISE_ID))
                    .thenReturn(Optional.of(doc));
            when(pdfDocumentPort.save(any())).thenAnswer(inv -> inv.getArgument(0));
            when(pdfFieldPort.findByPdfDocumentId(docId)).thenReturn(List.of());

            PdfExerciseDocumentDto result = service.updateSourcePageIndices(
                    EXERCISE_ID, docId, List.of(1, 2, 3, 4), USER_ID);

            assertThat(result.sourcePageIndices()).containsExactly(1, 2, 3, 4);
            // Page 0 was removed
            verify(pdfFieldPort).deleteByPdfDocumentIdAndPageIndexIn(docId, List.of(0));
        }

        @Test
        @DisplayName("null materialization: delete last page from null mapping")
        void deleteLastPageFromNullMapping() {
            stubAuthorizeForEdit();
            UUID docId = UUID.randomUUID();
            PdfExerciseDocumentEntity doc = mockDocument(docId, 5, null);

            when(pdfDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(docId, EXERCISE_ID))
                    .thenReturn(Optional.of(doc));
            when(pdfDocumentPort.save(any())).thenAnswer(inv -> inv.getArgument(0));
            when(pdfFieldPort.findByPdfDocumentId(docId)).thenReturn(List.of());

            PdfExerciseDocumentDto result = service.updateSourcePageIndices(
                    EXERCISE_ID, docId, List.of(0, 1, 2, 3), USER_ID);

            assertThat(result.sourcePageIndices()).containsExactly(0, 1, 2, 3);
            // Page 4 was removed
            verify(pdfFieldPort).deleteByPdfDocumentIdAndPageIndexIn(docId, List.of(4));
        }

        @Test
        @DisplayName("null materialization: delete middle page from null mapping")
        void deleteMiddlePageFromNullMapping() {
            stubAuthorizeForEdit();
            UUID docId = UUID.randomUUID();
            PdfExerciseDocumentEntity doc = mockDocument(docId, 5, null);

            when(pdfDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(docId, EXERCISE_ID))
                    .thenReturn(Optional.of(doc));
            when(pdfDocumentPort.save(any())).thenAnswer(inv -> inv.getArgument(0));
            when(pdfFieldPort.findByPdfDocumentId(docId)).thenReturn(List.of());

            PdfExerciseDocumentDto result = service.updateSourcePageIndices(
                    EXERCISE_ID, docId, List.of(0, 1, 3, 4), USER_ID);

            assertThat(result.sourcePageIndices()).containsExactly(0, 1, 3, 4);
            // Page 2 was removed
            verify(pdfFieldPort).deleteByPdfDocumentIdAndPageIndexIn(docId, List.of(2));
        }

        @Test
        @DisplayName("preserves source page ordering")
        void preservesSourcePageOrdering() {
            stubAuthorizeForEdit();
            UUID docId = UUID.randomUUID();
            PdfExerciseDocumentEntity doc = mockDocument(docId, 6, List.of(0, 1, 2, 3, 4, 5));

            when(pdfDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(docId, EXERCISE_ID))
                    .thenReturn(Optional.of(doc));
            when(pdfDocumentPort.save(any())).thenAnswer(inv -> inv.getArgument(0));
            when(pdfFieldPort.findByPdfDocumentId(docId)).thenReturn(List.of());

            PdfExerciseDocumentDto result = service.updateSourcePageIndices(
                    EXERCISE_ID, docId, List.of(0, 5, 2, 3), USER_ID);

            assertThat(result.sourcePageIndices()).containsExactly(0, 5, 2, 3);
        }
    }
}
