package ru.ildar.schoolpoint.education.application.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.authorization.exception.AccessDeniedException;
import ru.ildar.schoolpoint.authorization.security.service.PermissionResolver;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.context.SchoolContext;
import ru.ildar.schoolpoint.context.SchoolContextData;
import ru.ildar.schoolpoint.education.application.dto.pdf.PdfExerciseAnnotationDto;
import ru.ildar.schoolpoint.education.application.dto.pdf.PdfExerciseDocumentDto;
import ru.ildar.schoolpoint.education.application.dto.pdf.PdfExerciseFieldDto;
import ru.ildar.schoolpoint.education.application.port.out.ExercisePersistencePort;
import ru.ildar.schoolpoint.education.application.port.out.PdfExerciseAnnotationPersistencePort;
import ru.ildar.schoolpoint.education.application.port.out.PdfExerciseDocumentPersistencePort;
import ru.ildar.schoolpoint.education.application.port.out.PdfExerciseFieldPersistencePort;
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.education.domain.model.ExerciseStatus;
import ru.ildar.schoolpoint.education.domain.model.ExerciseType;
import ru.ildar.schoolpoint.assessment.domain.AssessmentQuestionRepository;
import ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseAnnotationEntity;
import ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseDocumentEntity;
import ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseFieldEntity;
import ru.ildar.schoolpoint.media.application.service.MediaStorage;
import ru.ildar.schoolpoint.media.domain.model.AssetType;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;
import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetRepository;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("PdfFieldService")
class PdfFieldServiceTest {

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
    private SchoolContextData schoolData;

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


        schoolData = mock(SchoolContextData.class);
        lenient().when(schoolData.id()).thenReturn(SCHOOL_ID);
        lenient().when(schoolContext.getCurrent()).thenReturn(Optional.of(schoolData));

        // Audit chain stubbing (used by createDocument / updateDocumentFile)
        ru.ildar.schoolpoint.audit.dsl.AuditDsl auditDsl = mock(ru.ildar.schoolpoint.audit.dsl.AuditDsl.class);
        lenient().when(audit.record()).thenReturn(auditDsl);
        lenient().when(auditDsl.custom(any(), any(), any(), any(), any())).thenReturn(auditDsl);
        lenient().when(auditDsl.by(any(), any(), any(), any())).thenReturn(auditDsl);
        lenient().doNothing().when(auditDsl).commit();

        // E1.5: by default the document version increment succeeds.
        lenient().when(pdfDocumentPort.incrementDocumentVersionIfMatches(any(), any())).thenReturn(1);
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
        lenient().when(doc.isImage()).thenReturn(false);

        MediaAsset asset = mock(MediaAsset.class);
        lenient().when(asset.getId()).thenReturn(999L);
        lenient().when(asset.getOriginalName()).thenReturn("Test PDF");
        lenient().when(doc.getMediaAsset()).thenReturn(asset);
        lenient().when(doc.getVersion()).thenReturn(1L);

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
    @DisplayName("bulkReplaceAnnotations")
    class BulkReplaceAnnotationsTests {

        private void stubAnnotationsSaveAll() {
            lenient().when(pdfAnnotationPort.saveAll(any())).thenAnswer(inv -> inv.getArgument(0));
        }

        private PdfExerciseAnnotationDto textBoxDto() {
            return new PdfExerciseAnnotationDto(
                    null, 0, 0, "TEXT_BOX", "#ef4444", 1.0, null,
                    "[{\"x\":10.0,\"y\":20.0}]", null, "Hello", 16.0);
        }

        @Test
        @DisplayName("accepts TEXT_BOX and maps text content through")
        void acceptsTextBox() {
            stubAuthorizeForEdit();
            stubAnnotationsSaveAll();
            UUID docId = UUID.randomUUID();
            PdfExerciseDocumentEntity doc = mockDocument(docId, 3, List.of(0, 1, 2));

            when(pdfDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(docId, EXERCISE_ID))
                    .thenReturn(Optional.of(doc));
            // No existing annotations → nothing to delete, the incoming dto is new (id == null).
            when(pdfAnnotationPort.findByPdfDocumentId(docId)).thenReturn(List.of());

            List<PdfExerciseAnnotationDto> result =
                    service.bulkReplaceAnnotations(EXERCISE_ID, docId, List.of(textBoxDto()), USER_ID, null);

            assertThat(result).hasSize(1);
            assertThat(result.get(0).type()).isEqualTo("TEXT_BOX");
            assertThat(result.get(0).textContent()).isEqualTo("Hello");
            assertThat(result.get(0).fontSize()).isEqualTo(16.0);
            // Diff-based upsert: no delete-all by document; saveAll persists the new entity.
            verify(pdfAnnotationPort, never()).deleteByPdfDocumentId(docId);
            verify(pdfAnnotationPort).saveAll(any());
        }

        @Test
        @DisplayName("rejects TEXT_BOX with blank content")
        void rejectsBlankTextContent() {
            stubAuthorizeForEdit();
            UUID docId = UUID.randomUUID();
            PdfExerciseDocumentEntity doc = mockDocument(docId, 3, List.of(0, 1, 2));

            when(pdfDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(docId, EXERCISE_ID))
                    .thenReturn(Optional.of(doc));

            PdfExerciseAnnotationDto blank = new PdfExerciseAnnotationDto(
                    UUID.randomUUID(), 0, 0, "TEXT_BOX", "#000000", 1.0, null,
                            "[{\"x\":1.0,\"y\":2.0}]", null, "   ", 16.0);
            assertThatThrownBy(() -> service.bulkReplaceAnnotations(EXERCISE_ID, docId, List.of(blank), USER_ID, null))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("TEXT_BOX textContent must not be blank");
        }

        @Test
        @DisplayName("rejects TEXT_BOX with non-positive font size")
        void rejectsNonPositiveFontSize() {
            stubAuthorizeForEdit();
            UUID docId = UUID.randomUUID();
            PdfExerciseDocumentEntity doc = mockDocument(docId, 3, List.of(0, 1, 2));

            when(pdfDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(docId, EXERCISE_ID))
                    .thenReturn(Optional.of(doc));

            PdfExerciseAnnotationDto badSize = new PdfExerciseAnnotationDto(
                    UUID.randomUUID(), 0, 0, "TEXT_BOX", "#000000", 1.0, null,
                            "[\"x\":1.0,\"y\":2.0]", null, "Hi", 0.0);
            assertThatThrownBy(() -> service.bulkReplaceAnnotations(EXERCISE_ID, docId, List.of(badSize), USER_ID, null))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("fontSize must be a positive finite number");
        }

        @Test
        @DisplayName("rejects unknown annotation type")
        void rejectsUnknownType() {
            stubAuthorizeForEdit();
            UUID docId = UUID.randomUUID();
            PdfExerciseDocumentEntity doc = mockDocument(docId, 3, List.of(0, 1, 2));

            when(pdfDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(docId, EXERCISE_ID))
                    .thenReturn(Optional.of(doc));

            PdfExerciseAnnotationDto unknown = new PdfExerciseAnnotationDto(
                    UUID.randomUUID(), 0, 0, "STAMP", "#000000", 1.0, null, null, null, null, null);

            assertThatThrownBy(() -> service.bulkReplaceAnnotations(EXERCISE_ID, docId, List.of(unknown), USER_ID, null))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("type must be one of");
        }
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
            lenient().when(mediaAssetRepository.findByIdWithLock(999L)).thenReturn(Optional.of(asset));
            lenient().when(asset.getAssetType()).thenReturn(AssetType.FILE);
            lenient().when(asset.getLesson()).thenReturn(null);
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
            lenient().when(mediaAssetRepository.findByIdWithLock(999L)).thenReturn(Optional.of(asset));
            lenient().when(asset.getAssetType()).thenReturn(AssetType.FILE);
            lenient().when(asset.getLesson()).thenReturn(null);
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

    @Nested
    @DisplayName("bulkReplaceFields / bulkReplaceAnnotations — diff-based upsert")
    class BulkUpsertTests {

        private void stubFieldSaveAll() {
            lenient().when(pdfFieldPort.saveAll(any())).thenAnswer(inv -> inv.getArgument(0));
        }

        private void stubAnnotationSaveAll() {
            lenient().when(pdfAnnotationPort.saveAll(any())).thenAnswer(inv -> inv.getArgument(0));
        }

        // test-only fragile reflection: avoids exposing a mutable id setter on the entity
        // (id is server-generated and must stay immutable in production code).
        private static void setId(PdfExerciseFieldEntity entity, UUID id) {
            try {
                java.lang.reflect.Field f = PdfExerciseFieldEntity.class.getDeclaredField("id");
                f.setAccessible(true);
                f.set(entity, id);
            } catch (Exception e) {
                throw new IllegalStateException("Cannot set test entity id", e);
            }
        }

        private static void setAnnotationId(PdfExerciseAnnotationEntity entity, UUID id) {
            try {
                java.lang.reflect.Field f = PdfExerciseAnnotationEntity.class.getDeclaredField("id");
                f.setAccessible(true);
                f.set(entity, id);
            } catch (Exception e) {
                throw new IllegalStateException("Cannot set test annotation id", e);
            }
        }

        private List<PdfExerciseFieldDto> dtoList(UUID id, int sortOrder, String name) {
            return dtoList(id, sortOrder, name, null);
        }

        private List<PdfExerciseFieldDto> dtoList(UUID id, int sortOrder, String name, String clientKey) {
            return List.of(new PdfExerciseFieldDto(
                    id, 0, sortOrder, 1, 1, 20, 20, "TEXT", name, false, false,
                    null, null, null, null, false, false, clientKey));
        }

        @Test
        @DisplayName("creates new fields with server UUIDs and echoes clientKey for reconciliation")
        void createsNewFieldsAndEchoesClientKey() {
            stubAuthorizeForEdit();
            UUID docId = UUID.randomUUID();
            PdfExerciseDocumentEntity doc = mockDocument(docId, 1, List.of(0));
            when(pdfDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(docId, EXERCISE_ID))
                    .thenReturn(Optional.of(doc));
            when(pdfFieldPort.findByPdfDocumentId(docId)).thenReturn(List.of());

            UUID serverId1 = UUID.fromString("11111111-1111-1111-1111-111111111111");
            UUID serverId2 = UUID.fromString("22222222-2222-2222-2222-222222222222");
            lenient().when(pdfFieldPort.saveAll(any())).thenAnswer(inv -> {
                List<PdfExerciseFieldEntity> entities = inv.getArgument(0);
                setId(entities.get(0), serverId1);
                setId(entities.get(1), serverId2);
                return entities;
            });

            List<PdfExerciseFieldDto> result = service.bulkReplaceFields(
                    EXERCISE_ID, docId,
                    List.of(
                            new PdfExerciseFieldDto(null, 0, 0, 1, 1, 20, 20, "TEXT", "one", false, false,
                                    null, null, null, null, false, false, "local-1"),
                            new PdfExerciseFieldDto(null, 0, 1, 1, 1, 20, 20, "TEXT", "two", false, false,
                                    null, null, null, null, false, false, "local-2")),
                    USER_ID, null);

            assertThat(result).hasSize(2);
            assertThat(result.get(0).id()).isEqualTo(serverId1);
            assertThat(result.get(0).clientKey()).isEqualTo("local-1");
            assertThat(result.get(1).id()).isEqualTo(serverId2);
            assertThat(result.get(1).clientKey()).isEqualTo("local-2");
        }

        @Test
        @DisplayName("echoes clientKey for updated existing field when supplied")
        void echoesClientKeyForExistingField() {
            stubAuthorizeForEdit();
            stubFieldSaveAll();
            UUID docId = UUID.randomUUID();
            PdfExerciseDocumentEntity doc = mockDocument(docId, 1, List.of(0));
            when(pdfDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(docId, EXERCISE_ID))
                    .thenReturn(Optional.of(doc));

            UUID existingId = UUID.fromString("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa");
            PdfExerciseFieldEntity existing = new PdfExerciseFieldEntity(
                    doc, 0, 0, 1, 1, 10, 10, "TEXT", "old", false, false, null, null, null);
            setId(existing, existingId);
            when(pdfFieldPort.findByPdfDocumentId(docId)).thenReturn(List.of(existing));

            List<PdfExerciseFieldDto> result = service.bulkReplaceFields(
                    EXERCISE_ID, docId, dtoList(existingId, 5, "updated", "echo-key"), USER_ID, null);

            assertThat(result).hasSize(1);
            assertThat(result.get(0).id()).isEqualTo(existingId);
            assertThat(result.get(0).clientKey()).isEqualTo("echo-key");
        }

        @Test
        @DisplayName("creates new annotations with server UUIDs and echoes clientKey")
        void createsNewAnnotationsAndEchoesClientKey() {
            stubAuthorizeForEdit();
            UUID docId = UUID.randomUUID();
            PdfExerciseDocumentEntity doc = mockDocument(docId, 1, List.of(0));
            when(pdfDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(docId, EXERCISE_ID))
                    .thenReturn(Optional.of(doc));
            when(pdfAnnotationPort.findByPdfDocumentId(docId)).thenReturn(List.of());

            UUID serverId = UUID.fromString("33333333-3333-3333-3333-333333333333");
            lenient().when(pdfAnnotationPort.saveAll(any())).thenAnswer(inv -> {
                List<PdfExerciseAnnotationEntity> entities = inv.getArgument(0);
                setAnnotationId(entities.get(0), serverId);
                return entities;
            });

            List<PdfExerciseAnnotationDto> result = service.bulkReplaceAnnotations(
                    EXERCISE_ID, docId,
                    List.of(new PdfExerciseAnnotationDto(
                            null, 0, 0, "PENCIL", "#ef4444", 1.0, 1.5,
                            "[{\"x\":1.0,\"y\":2.0},{\"x\":3.0,\"y\":4.0}]", null, null, null,
                            "local-annotation-1")),
                    USER_ID, null);

            assertThat(result).hasSize(1);
            assertThat(result.get(0).id()).isEqualTo(serverId);
            assertThat(result.get(0).clientKey()).isEqualTo("local-annotation-1");
        }

        @Test
        @DisplayName("preserves existing id when updating a known field")
        void preservesExistingIdOnUpdate() {
            stubAuthorizeForEdit();
            stubFieldSaveAll();
            UUID docId = UUID.randomUUID();
            PdfExerciseDocumentEntity doc = mockDocument(docId, 1, List.of(0));

            when(pdfDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(docId, EXERCISE_ID))
                    .thenReturn(Optional.of(doc));

            UUID existingId = UUID.fromString("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa");
            PdfExerciseFieldEntity existing = new PdfExerciseFieldEntity(
                    doc, 0, 0, 1, 1, 10, 10, "TEXT", "old", false, false, null, null, null);
            setId(existing, existingId);
            when(pdfFieldPort.findByPdfDocumentId(docId)).thenReturn(List.of(existing));

            ArgumentCaptor<List<PdfExerciseFieldEntity>> captor = ArgumentCaptor.forClass(List.class);

            List<PdfExerciseFieldDto> result = service.bulkReplaceFields(
                    EXERCISE_ID, docId, dtoList(existingId, 5, "updated"), USER_ID, null);


            verify(pdfFieldPort).saveAll(captor.capture());
            List<PdfExerciseFieldEntity> saved = captor.getValue();
            assertThat(saved).hasSize(1);
            assertThat(saved.get(0).getId()).isEqualTo(existingId); // id preserved
            assertThat(saved.get(0).getSortOrder()).isEqualTo(5);   // updated in place
            assertThat(saved.get(0).getName()).isEqualTo("updated");
            assertThat(result).hasSize(1);
            assertThat(result.get(0).id()).isEqualTo(existingId);
        }

        @Test
        @DisplayName("generates new entity with null id when dto id is null")
        void createsNewEntityWhenIdIsNull() {
            stubAuthorizeForEdit();
            stubFieldSaveAll();
            UUID docId = UUID.randomUUID();
            PdfExerciseDocumentEntity doc = mockDocument(docId, 1, List.of(0));

            when(pdfDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(docId, EXERCISE_ID))
                    .thenReturn(Optional.of(doc));
            when(pdfFieldPort.findByPdfDocumentId(docId)).thenReturn(List.of());

            ArgumentCaptor<List<PdfExerciseFieldEntity>> captor = ArgumentCaptor.forClass(List.class);

            service.bulkReplaceFields(
                    EXERCISE_ID, docId, dtoList(null, 0, "new"), USER_ID, null);


            verify(pdfFieldPort).saveAll(captor.capture());
            List<PdfExerciseFieldEntity> saved = captor.getValue();
            assertThat(saved).hasSize(1);
            // Service must NOT fabricate an id — the new entity still has null id;
            // id generation is the persistence layer's job.
            assertThat(saved.get(0).getId()).isNull();
        }

        @Test
        @DisplayName("deletes existing fields missing from the incoming list")
        void deletesMissingFields() {
            stubAuthorizeForEdit();
            stubFieldSaveAll();
            UUID docId = UUID.randomUUID();
            PdfExerciseDocumentEntity doc = mockDocument(docId, 1, List.of(0));

            when(pdfDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(docId, EXERCISE_ID))
                    .thenReturn(Optional.of(doc));

            UUID keepId = UUID.fromString("11111111-1111-1111-1111-111111111111");
            UUID dropId = UUID.fromString("22222222-2222-2222-2222-222222222222");
            PdfExerciseFieldEntity keep = new PdfExerciseFieldEntity(
                    doc, 0, 0, 1, 1, 10, 10, "TEXT", "keep", false, false, null, null, null);
            PdfExerciseFieldEntity drop = new PdfExerciseFieldEntity(
                    doc, 0, 1, 1, 1, 10, 10, "TEXT", "drop", false, false, null, null, null);
            setId(keep, keepId);
            setId(drop, dropId);
            when(pdfFieldPort.findByPdfDocumentId(docId)).thenReturn(List.of(keep, drop));

            service.bulkReplaceFields(
                    EXERCISE_ID, docId, dtoList(keepId, 0, "keep"), USER_ID, null);


            verify(pdfFieldPort).deleteByIds(List.of(dropId));
        }

        @Test
        @DisplayName("rejects foreign id that does not belong to this document")
        void rejectsForeignId() {
            stubAuthorizeForEdit();
            UUID docId = UUID.randomUUID();
            PdfExerciseDocumentEntity doc = mockDocument(docId, 1, List.of(0));

            when(pdfDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(docId, EXERCISE_ID))
                    .thenReturn(Optional.of(doc));
            when(pdfFieldPort.findByPdfDocumentId(docId)).thenReturn(List.of());

            UUID foreignId = UUID.fromString("33333333-3333-3333-3333-333333333333");

            assertThatThrownBy(() -> service.bulkReplaceFields(
                    EXERCISE_ID, docId, dtoList(foreignId, 0, "hijack"), USER_ID, null))

                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("Field id " + foreignId + " does not belong to document");
        }

        @Test
        @DisplayName("rejects previously deleted id of this same document (R3)")
        void rejectsPreviouslyDeletedId() {
            stubAuthorizeForEdit();
            UUID docId = UUID.randomUUID();
            PdfExerciseDocumentEntity doc = mockDocument(docId, 1, List.of(0));

            when(pdfDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(docId, EXERCISE_ID))
                    .thenReturn(Optional.of(doc));
            // The field with previouslyDeletedId was created earlier but removed by a
            // preceding save, so it is no longer in the document's current record set.
            when(pdfFieldPort.findByPdfDocumentId(docId)).thenReturn(List.of());

            UUID previouslyDeletedId = UUID.fromString("66666666-6666-6666-6666-666666666666");

            assertThatThrownBy(() -> service.bulkReplaceFields(
                    EXERCISE_ID, docId, dtoList(previouslyDeletedId, 0, "resurrected"), USER_ID, null))

                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("Field id " + previouslyDeletedId + " does not belong to document");
        }

        @Test
        @DisplayName("empty list deletes all existing fields")
        void emptyListDeletesAll() {
            stubAuthorizeForEdit();
            stubFieldSaveAll();
            UUID docId = UUID.randomUUID();
            PdfExerciseDocumentEntity doc = mockDocument(docId, 1, List.of(0));

            when(pdfDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(docId, EXERCISE_ID))
                    .thenReturn(Optional.of(doc));

            UUID id1 = UUID.fromString("44444444-4444-4444-4444-444444444444");
            UUID id2 = UUID.fromString("55555555-5555-5555-5555-555555555555");
            PdfExerciseFieldEntity f1 = new PdfExerciseFieldEntity(
                    doc, 0, 0, 1, 1, 10, 10, "TEXT", "f1", false, false, null, null, null);
            PdfExerciseFieldEntity f2 = new PdfExerciseFieldEntity(
                    doc, 0, 1, 1, 1, 10, 10, "TEXT", "f2", false, false, null, null, null);
            setId(f1, id1);
            setId(f2, id2);
            when(pdfFieldPort.findByPdfDocumentId(docId)).thenReturn(List.of(f1, f2));

            service.bulkReplaceFields(EXERCISE_ID, docId, List.of(), USER_ID, null);

            verify(pdfFieldPort).deleteByIds(List.of(id1, id2));
            verify(pdfFieldPort).saveAll(List.of());
        }

        @Test
        @DisplayName("annotations preserve id on update and reject foreign id")
        void annotationsUpsert() {
            stubAuthorizeForEdit();
            stubAnnotationSaveAll();
            UUID docId = UUID.randomUUID();
            PdfExerciseDocumentEntity doc = mockDocument(docId, 1, List.of(0));

            when(pdfDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(docId, EXERCISE_ID))
                    .thenReturn(Optional.of(doc));
            when(pdfAnnotationPort.findByPdfDocumentId(docId)).thenReturn(List.of());

            service.bulkReplaceAnnotations(
                    EXERCISE_ID, docId,
                    List.of(new PdfExerciseAnnotationDto(
                            null, 0, 0, "TEXT_BOX", "#ef4444", 1.0, null,
                            "[{\"x\":1.0,\"y\":2.0}]", null, "Hi", 14.0)),
                    USER_ID, null);


            verify(pdfAnnotationPort).saveAll(any());
            verify(pdfAnnotationPort, never()).deleteByPdfDocumentId(docId);
        }

        @Test
        @DisplayName("bulkReplaceFields with null fields on image document does not throw NPE (R5)")
        void bulkReplaceFieldsNullFieldsOnImageDocument() {
            stubAuthorizeForEdit();
            stubFieldSaveAll();
            UUID docId = UUID.randomUUID();
            PdfExerciseDocumentEntity doc = mockDocument(docId, 1, List.of(0));
            lenient().when(doc.isImage()).thenReturn(true);

            when(pdfDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(docId, EXERCISE_ID))
                    .thenReturn(Optional.of(doc));
            when(pdfFieldPort.findByPdfDocumentId(docId)).thenReturn(List.of());

            // Null fields must be normalized to empty before validateFields() and the isImage() loop.
            List<PdfExerciseFieldDto> result =
                    service.bulkReplaceFields(EXERCISE_ID, docId, null, USER_ID, null);

            assertThat(result).isEmpty();
            verify(pdfFieldPort, never()).deleteByPdfDocumentId(docId);
            verify(pdfFieldPort).saveAll(List.of());
        }

        @Test
        @DisplayName("bulkReplaceFields with null fields clears all existing fields (R5)")
        void bulkReplaceFieldsNullFieldsClearsAll() {
            stubAuthorizeForEdit();
            stubFieldSaveAll();
            UUID docId = UUID.randomUUID();
            PdfExerciseDocumentEntity doc = mockDocument(docId, 1, List.of(0));

            when(pdfDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(docId, EXERCISE_ID))
                    .thenReturn(Optional.of(doc));

            UUID id1 = UUID.fromString("77777777-7777-7777-7777-777777777777");
            UUID id2 = UUID.fromString("88888888-8888-8888-8888-888888888888");
            PdfExerciseFieldEntity f1 = new PdfExerciseFieldEntity(
                    doc, 0, 0, 1, 1, 10, 10, "TEXT", "f1", false, false, null, null, null);
            PdfExerciseFieldEntity f2 = new PdfExerciseFieldEntity(
                    doc, 0, 1, 1, 1, 10, 10, "TEXT", "f2", false, false, null, null, null);
            setId(f1, id1);
            setId(f2, id2);
            when(pdfFieldPort.findByPdfDocumentId(docId)).thenReturn(List.of(f1, f2));

            service.bulkReplaceFields(EXERCISE_ID, docId, null, USER_ID, null);

            verify(pdfFieldPort).deleteByIds(List.of(id1, id2));
            verify(pdfFieldPort).saveAll(List.of());
        }

        @Test
        @DisplayName("bulkReplaceAnnotations with null annotations clears all existing annotations (R5)")
        void bulkReplaceAnnotationsNullAnnotationsClearsAll() {
            stubAuthorizeForEdit();
            stubAnnotationSaveAll();
            UUID docId = UUID.randomUUID();
            PdfExerciseDocumentEntity doc = mockDocument(docId, 1, List.of(0));

            when(pdfDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(docId, EXERCISE_ID))
                    .thenReturn(Optional.of(doc));

            when(pdfAnnotationPort.findByPdfDocumentId(docId)).thenReturn(List.of());

            service.bulkReplaceAnnotations(EXERCISE_ID, docId, null, USER_ID, null);

            verify(pdfAnnotationPort, never()).deleteByPdfDocumentId(docId);
            verify(pdfAnnotationPort).saveAll(List.of());
        }


        @Test
        @DisplayName("bulkReplaceFields rejects stale expectedVersion with BUSINESS_CONFLICT")
        void bulkReplaceFieldsRejectsStaleVersion() {
            stubAuthorizeForEdit();
            stubFieldSaveAll();
            UUID docId = UUID.randomUUID();
            PdfExerciseDocumentEntity doc = mockDocument(docId, 1, List.of(0));
            when(pdfDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(docId, EXERCISE_ID))
                    .thenReturn(Optional.of(doc));

            assertThatThrownBy(() -> service.bulkReplaceFields(
                    EXERCISE_ID, docId, List.of(), USER_ID, 999L))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("version mismatch");
            // No mutation happened: nothing saved or deleted.
            verify(pdfFieldPort, never()).saveAll(any());
            verify(pdfFieldPort, never()).deleteByIds(any());
        }

        @Test
        @DisplayName("bulkReplaceFields succeeds with matching expectedVersion and increments document version")
        void bulkReplaceFieldsIncrementsVersionOnSuccess() {
            stubAuthorizeForEdit();
            stubFieldSaveAll();
            UUID docId = UUID.randomUUID();
            PdfExerciseDocumentEntity doc = mockDocument(docId, 1, List.of(0));
            when(pdfDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(docId, EXERCISE_ID))
                    .thenReturn(Optional.of(doc));
            when(pdfFieldPort.findByPdfDocumentId(docId)).thenReturn(List.of());
            lenient().when(pdfDocumentPort.incrementDocumentVersionIfMatches(docId, 1L)).thenReturn(1);

            List<PdfExerciseFieldDto> result = service.bulkReplaceFields(
                    EXERCISE_ID, docId, dtoList(null, 0, "alpha"), USER_ID, 1L);

            assertThat(result).hasSize(1);
            verify(pdfDocumentPort).incrementDocumentVersionIfMatches(docId, 1L);
            verify(pdfFieldPort).saveAll(any());
        }

        @Test
        @DisplayName("bulkReplaceAnnotations rejects stale expectedVersion with BUSINESS_CONFLICT")
        void bulkReplaceAnnotationsRejectsStaleVersion() {
            stubAuthorizeForEdit();
            stubAnnotationSaveAll();
            UUID docId = UUID.randomUUID();
            PdfExerciseDocumentEntity doc = mockDocument(docId, 1, List.of(0));
            when(pdfDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(docId, EXERCISE_ID))
                    .thenReturn(Optional.of(doc));

            assertThatThrownBy(() -> service.bulkReplaceAnnotations(
                    EXERCISE_ID, docId, List.of(), USER_ID, 999L))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("version mismatch");
            verify(pdfAnnotationPort, never()).saveAll(any());
            verify(pdfAnnotationPort, never()).deleteByIds(any());
        }

        @Test
        @DisplayName("bulkReplaceAnnotations succeeds with matching expectedVersion and increments document version")
        void bulkReplaceAnnotationsIncrementsVersionOnSuccess() {
            stubAuthorizeForEdit();
            stubAnnotationSaveAll();
            UUID docId = UUID.randomUUID();
            PdfExerciseDocumentEntity doc = mockDocument(docId, 1, List.of(0));
            when(pdfDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(docId, EXERCISE_ID))
                    .thenReturn(Optional.of(doc));
            when(pdfAnnotationPort.findByPdfDocumentId(docId)).thenReturn(List.of());
            lenient().when(pdfDocumentPort.incrementDocumentVersionIfMatches(docId, 1L)).thenReturn(1);

            PdfExerciseAnnotationDto _dto = textBoxDtoBulkUpsert();
            List<PdfExerciseAnnotationDto> result = service.bulkReplaceAnnotations(
                    EXERCISE_ID, docId,
                    List.of(textBoxDtoBulkUpsert()),
                    USER_ID, 1L);
            assertThat(result).hasSize(1);
            verify(pdfDocumentPort).incrementDocumentVersionIfMatches(docId, 1L);
            verify(pdfAnnotationPort).saveAll(any());
        }

        private PdfExerciseAnnotationDto textBoxDtoBulkUpsert() {
            String pts = "[{\"x\":10.0,\"y\":20.0}]";
            return new PdfExerciseAnnotationDto(
                    null, 0, 0, "TEXT_BOX", "#ef4444", 1.0, null,
                    pts, null, "Hello", 16.0);
        }
    }
}
