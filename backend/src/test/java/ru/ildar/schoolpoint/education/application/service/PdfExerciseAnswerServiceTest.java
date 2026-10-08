package ru.ildar.schoolpoint.education.application.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.ConflictException;
import ru.ildar.schoolpoint.context.SchoolContext;
import ru.ildar.schoolpoint.context.SchoolContextData;
import ru.ildar.schoolpoint.education.application.dto.pdf.PdfExerciseAnswerResult;
import ru.ildar.schoolpoint.education.application.dto.pdf.PdfFieldAnswerStatus;
import ru.ildar.schoolpoint.education.application.dto.pdf.StudentPdfExerciseDocumentDto;
import ru.ildar.schoolpoint.education.application.dto.pdf.SubmitPdfExerciseAnswersRequest;
import ru.ildar.schoolpoint.education.application.port.out.ExercisePersistencePort;
import ru.ildar.schoolpoint.education.application.port.out.PdfExerciseAttemptPersistencePort;
import ru.ildar.schoolpoint.education.application.port.out.PdfExerciseDocumentPersistencePort;
import ru.ildar.schoolpoint.education.application.port.out.PdfExerciseFieldPersistencePort;
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.education.domain.model.ExerciseStatus;
import ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseAttemptEntity;
import ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseDocumentEntity;
import ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseFieldEntity;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("PdfExerciseAnswerService — student solve")
class PdfExerciseAnswerServiceTest {

    @Mock
    private PdfExerciseDocumentPersistencePort pdfDocumentPort;
    @Mock
    private PdfExerciseFieldPersistencePort pdfFieldPort;
    @Mock
    private PdfExerciseAttemptPersistencePort pdfAttemptPort;
    @Mock
    private ExercisePersistencePort exercisePersistencePort;
    @Mock
    private SchoolContext schoolContext;

    private PdfExerciseAnswerService service;

    private static final Long USER_ID = 7L;
    private static final Long EXERCISE_ID = 10L;
    private static final Long SCHOOL_ID = 100L;

    private Exercise exercise;
    private PdfExerciseDocumentEntity document;
    private UUID documentId;

    @BeforeEach
    void setUp() {
        service = new PdfExerciseAnswerService(
                pdfDocumentPort, pdfFieldPort, pdfAttemptPort,
                exercisePersistencePort, schoolContext, new ObjectMapper());

        exercise = org.mockito.Mockito.mock(Exercise.class);
        lenient().when(exercise.getId()).thenReturn(EXERCISE_ID);
        lenient().when(exercise.getStatus()).thenReturn(ExerciseStatus.PUBLISHED);
        lenient().when(exercise.getBasePoints()).thenReturn(null);

        SchoolContextData schoolData = org.mockito.Mockito.mock(SchoolContextData.class);
        lenient().when(schoolData.id()).thenReturn(SCHOOL_ID);
        lenient().when(schoolContext.getCurrent()).thenReturn(Optional.of(schoolData));

        documentId = UUID.randomUUID();
        document = org.mockito.Mockito.mock(PdfExerciseDocumentEntity.class);
        lenient().when(document.getId()).thenReturn(documentId);
        lenient().when(document.getExercise()).thenReturn(exercise);
        lenient().when(document.getPageCount()).thenReturn(1);
        lenient().when(document.getEffectiveSourcePageIndices()).thenReturn(List.of(0));
        lenient().when(document.getEffectiveTitle()).thenReturn("Doc");
        lenient().when(document.getSourceType()).thenReturn("IMAGE");
        lenient().when(document.getQuestion()).thenReturn(null);

        lenient().when(exercisePersistencePort.findByIdAndSchoolIdVisible(eq(EXERCISE_ID), eq(SCHOOL_ID), eq(USER_ID)))
                .thenReturn(Optional.of(exercise));
        lenient().when(pdfDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(eq(documentId), eq(EXERCISE_ID)))
                .thenReturn(Optional.of(document));
        lenient().when(pdfAttemptPort.save(any())).thenAnswer(inv -> inv.getArgument(0));
    }

    private PdfExerciseFieldEntity field(String type, String correctAnswersJson) {
        PdfExerciseFieldEntity f = org.mockito.Mockito.mock(PdfExerciseFieldEntity.class);
        lenient().when(f.getId()).thenReturn(UUID.randomUUID());
        lenient().when(f.getPageIndex()).thenReturn(0);
        lenient().when(f.getSortOrder()).thenReturn(0);
        lenient().when(f.getX()).thenReturn(10.0);
        lenient().when(f.getY()).thenReturn(20.0);
        lenient().when(f.getWidth()).thenReturn(100.0);
        lenient().when(f.getHeight()).thenReturn(20.0);
        lenient().when(f.getFieldType()).thenReturn(type);
        lenient().when(f.getName()).thenReturn("field");
        lenient().when(f.getRequired()).thenReturn(false);
        lenient().when(f.getReadOnly()).thenReturn(false);
        lenient().when(f.getCorrectAnswers()).thenReturn(correctAnswersJson);
        lenient().when(f.getCaseSensitive()).thenReturn(false);
        lenient().when(f.getExactMatch()).thenReturn(false);
        return f;
    }

    private Map<String, Object> answersOf(Object... kvs) {
        Map<String, Object> m = new LinkedHashMap<>();
        for (int i = 0; i < kvs.length; i += 2) {
            m.put((String) kvs[i], kvs[i + 1]);
        }
        return m;
    }

    @Nested
    @DisplayName("submitAnswers")
    class SubmitTests {

        @Test
        @DisplayName("grades TEXT + CHECKBOX, persists attempt with snapshot")
        void gradesAndPersists() {
            PdfExerciseFieldEntity text = field("TEXT", "[\"Иван\"]");
            PdfExerciseFieldEntity check = field("CHECKBOX", "[\"true\"]");
            when(pdfFieldPort.findByPdfDocumentId(documentId)).thenReturn(List.of(text, check));

            PdfExerciseAnswerResult result = service.submitAnswers(EXERCISE_ID, documentId,
                    new SubmitPdfExerciseAnswersRequest(documentId, answersOf(
                            text.getId().toString(), "иван",
                            check.getId().toString(), true)),
                    USER_ID);

            assertThat(result.evaluationStatus()).isEqualTo("EVALUATED");
            assertThat(result.fieldStatuses()).containsEntry(text.getId().toString(), PdfFieldAnswerStatus.CORRECT);
            assertThat(result.fieldStatuses()).containsEntry(check.getId().toString(), PdfFieldAnswerStatus.CORRECT);
            assertThat(result.correct()).isTrue();
            assertThat(result.earnedPoints()).isEqualTo(2);
            assertThat(result.maxPoints()).isEqualTo(2);
            assertThat(result.attemptId()).isNotNull();

            ArgumentCaptor<PdfExerciseAttemptEntity> captor =
                    ArgumentCaptor.forClass(PdfExerciseAttemptEntity.class);
            verify(pdfAttemptPort).save(captor.capture());
            assertThat(captor.getValue().getStudentId()).isEqualTo(USER_ID);
            assertThat(captor.getValue().getAnswerJson()).contains("иван");
            assertThat(captor.getValue().getSnapshotJson()).contains("Иван");
        }

        @Test
        @DisplayName("wrong answers are INCORRECT with proportional points")
        void wrongAnswers() {
            PdfExerciseFieldEntity text = field("TEXT", "[\"Иван\"]");
            PdfExerciseFieldEntity check = field("CHECKBOX", "[\"true\"]");
            when(pdfFieldPort.findByPdfDocumentId(documentId)).thenReturn(List.of(text, check));

            PdfExerciseAnswerResult result = service.submitAnswers(EXERCISE_ID, documentId,
                    new SubmitPdfExerciseAnswersRequest(documentId, answersOf(
                            text.getId().toString(), "Петр",
                            check.getId().toString(), false)),
                    USER_ID);

            assertThat(result.correct()).isFalse();
            assertThat(result.earnedPoints()).isEqualTo(0);
            assertThat(result.fieldStatuses()).containsEntry(text.getId().toString(), PdfFieldAnswerStatus.INCORRECT);
        }

        @Test
        @DisplayName("empty reference answers are NOT_EVALUATED")
        void emptyReferenceNotEvaluated() {
            PdfExerciseFieldEntity text = field("TEXT", null);
            when(pdfFieldPort.findByPdfDocumentId(documentId)).thenReturn(List.of(text));

            PdfExerciseAnswerResult result = service.submitAnswers(EXERCISE_ID, documentId,
                    new SubmitPdfExerciseAnswersRequest(documentId,
                            answersOf(text.getId().toString(), "что угодно")),
                    USER_ID);

            assertThat(result.evaluationStatus()).isEqualTo("NOT_EVALUATED");
            assertThat(result.correct()).isNull();
            assertThat(result.earnedPoints()).isNull();
        }

        @Test
        @DisplayName("key mismatch is 400")
        void keyMismatch() {
            PdfExerciseFieldEntity text = field("TEXT", "[\"Иван\"]");
            when(pdfFieldPort.findByPdfDocumentId(documentId)).thenReturn(List.of(text));

            assertThatThrownBy(() -> service.submitAnswers(EXERCISE_ID, documentId,
                    new SubmitPdfExerciseAnswersRequest(documentId, Map.of("nope", "x")),
                    USER_ID)).isInstanceOf(BusinessException.class);
        }

        @Test
        @DisplayName("DRAFT exercise is 409")
        void draftConflict() {
            lenient().when(exercise.getStatus()).thenReturn(ExerciseStatus.DRAFT);
            PdfExerciseFieldEntity text = field("TEXT", "[\"Иван\"]");
            lenient().when(pdfFieldPort.findByPdfDocumentId(documentId)).thenReturn(List.of(text));

            assertThatThrownBy(() -> service.submitAnswers(EXERCISE_ID, documentId,
                    new SubmitPdfExerciseAnswersRequest(documentId,
                            answersOf(text.getId().toString(), "Иван")),
                    USER_ID)).isInstanceOf(ConflictException.class);
        }

        @Test
        @DisplayName("wrong value type for CHECKBOX is 400")
        void checkboxTypeMismatch() {
            PdfExerciseFieldEntity check = field("CHECKBOX", "[\"true\"]");
            when(pdfFieldPort.findByPdfDocumentId(documentId)).thenReturn(List.of(check));

            assertThatThrownBy(() -> service.submitAnswers(EXERCISE_ID, documentId,
                    new SubmitPdfExerciseAnswersRequest(documentId,
                            answersOf(check.getId().toString(), "да")),
                    USER_ID)).isInstanceOf(BusinessException.class);
        }

        @Test
        @DisplayName("TRUE_FALSE grades T/F strings case-insensitively")
        void trueFalseStrings() {
            PdfExerciseFieldEntity tf = field("TRUE_FALSE", "[\"T\"]");
            when(pdfFieldPort.findByPdfDocumentId(documentId)).thenReturn(List.of(tf));

            PdfExerciseAnswerResult ok = service.submitAnswers(EXERCISE_ID, documentId,
                    new SubmitPdfExerciseAnswersRequest(documentId,
                            answersOf(tf.getId().toString(), "t")),
                    USER_ID);
            assertThat(ok.fieldStatuses()).containsEntry(tf.getId().toString(), PdfFieldAnswerStatus.CORRECT);

            PdfExerciseAnswerResult wrong = service.submitAnswers(EXERCISE_ID, documentId,
                    new SubmitPdfExerciseAnswersRequest(documentId,
                            answersOf(tf.getId().toString(), "F")),
                    USER_ID);
            assertThat(wrong.fieldStatuses()).containsEntry(tf.getId().toString(), PdfFieldAnswerStatus.INCORRECT);
            assertThat(wrong.correct()).isFalse();
        }

        @Test
        @DisplayName("TRUE_FALSE accepts legacy booleans, empty counts as answered-wrong")
        void trueFalseLegacyAndEmpty() {
            PdfExerciseFieldEntity tf = field("TRUE_FALSE", "[\"F\"]");
            when(pdfFieldPort.findByPdfDocumentId(documentId)).thenReturn(List.of(tf));

            PdfExerciseAnswerResult legacy = service.submitAnswers(EXERCISE_ID, documentId,
                    new SubmitPdfExerciseAnswersRequest(documentId,
                            answersOf(tf.getId().toString(), false)),
                    USER_ID);
            assertThat(legacy.fieldStatuses()).containsEntry(tf.getId().toString(), PdfFieldAnswerStatus.CORRECT);

            PdfExerciseAnswerResult empty = service.submitAnswers(EXERCISE_ID, documentId,
                    new SubmitPdfExerciseAnswersRequest(documentId,
                            answersOf(tf.getId().toString(), "")),
                    USER_ID);
            assertThat(empty.evaluationStatus()).isEqualTo("EVALUATED");
            assertThat(empty.fieldStatuses()).containsEntry(tf.getId().toString(), PdfFieldAnswerStatus.INCORRECT);
        }

        @Test
        @DisplayName("garbage value type for TRUE_FALSE is 400")
        void trueFalseTypeMismatch() {
            PdfExerciseFieldEntity tf = field("TRUE_FALSE", "[\"T\"]");
            when(pdfFieldPort.findByPdfDocumentId(documentId)).thenReturn(List.of(tf));

            assertThatThrownBy(() -> service.submitAnswers(EXERCISE_ID, documentId,
                    new SubmitPdfExerciseAnswersRequest(documentId,
                            answersOf(tf.getId().toString(), "да")),
                    USER_ID)).isInstanceOf(BusinessException.class);
        }

        @Test
        @DisplayName("TRUE_FALSE reference accepts long TRUE/FALSE variants")
        void trueFalseLongReference() {
            PdfExerciseFieldEntity tf = field("TRUE_FALSE", "[\"True\"]");
            when(pdfFieldPort.findByPdfDocumentId(documentId)).thenReturn(List.of(tf));

            PdfExerciseAnswerResult result = service.submitAnswers(EXERCISE_ID, documentId,
                    new SubmitPdfExerciseAnswersRequest(documentId,
                            answersOf(tf.getId().toString(), "T")),
                    USER_ID);
            assertThat(result.fieldStatuses()).containsEntry(tf.getId().toString(), PdfFieldAnswerStatus.CORRECT);
        }
    }

    @Nested
    @DisplayName("listStudentDocuments")
    class ListTests {

        @Test
        @DisplayName("returns fields without reference answers")
        void stripsReferenceAnswers() {
            PdfExerciseFieldEntity text = field("TEXT", "[\"Секрет\"]");
            when(pdfDocumentPort.findByExercise_IdAndIsDeletedFalse(EXERCISE_ID))
                    .thenReturn(List.of(document));
            when(pdfFieldPort.findByPdfDocumentId(documentId)).thenReturn(List.of(text));

            List<StudentPdfExerciseDocumentDto> docs =
                    service.listStudentDocuments(EXERCISE_ID, USER_ID);

            assertThat(docs).hasSize(1);
            assertThat(docs.get(0).fields()).hasSize(1);
            assertThat(docs.get(0).fields().get(0).fieldType()).isEqualTo("TEXT");
        }
    }
}
