package ru.ildar.schoolpoint.education.application.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.assessment.application.dto.QuestionOptionResponse;
import ru.ildar.schoolpoint.assessment.application.dto.QuestionResponse;
import ru.ildar.schoolpoint.assessment.application.dto.QuestionVersionResponse;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputContentElement;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputDefinition;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputQuestionContent;
import ru.ildar.schoolpoint.assessment.domain.InputType;
import ru.ildar.schoolpoint.education.application.dto.export.ExportAudience;
import ru.ildar.schoolpoint.education.application.dto.export.ExportDocumentResponse;
import ru.ildar.schoolpoint.education.application.dto.export.ExportQuestionResponse;
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.education.domain.model.ExerciseType;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

@DisplayName("ExerciseExportService: Exercise → ExportDocument mapping")
class ExerciseExportServiceTest {

    private ExerciseExportService service;

    @BeforeEach
    void setUp() {
        service = new ExerciseExportService();
    }

    private Exercise makeExercise(String title, String description, ExerciseType type) {
        return new Exercise("EX-001", title, description, type,
                10, 15, 1L, 1L, 1L);
    }

    private QuestionVersionResponse makeChoiceVersion(
            UUID versionId, String questionText,
            List<QuestionOptionResponse> options) {
        return new QuestionVersionResponse(
                versionId, 1, "Title", questionText, "",
                "SINGLE_CHOICE", 1, 5, null,
                "PUBLISHED", "GLOBAL", null, null, null,
                1L, List.of(), options, null, null,
                ru.ildar.schoolpoint.assessment.domain.AnswerFeedbackMode.IMMEDIATE,
                Instant.now());
    }

    private QuestionVersionResponse makeOpenVersion(
            UUID versionId, String questionText, String correctAnswer) {
        var option = correctAnswer != null
                ? List.of(new QuestionOptionResponse(UUID.randomUUID(), correctAnswer, true, 1))
                : List.<QuestionOptionResponse>of();
        return new QuestionVersionResponse(
                versionId, 1, "Title", questionText, "",
                "SHORT_TEXT", 1, 5, null,
                "PUBLISHED", "GLOBAL", null, null, null,
                1L, List.of(), option, null, null,
                ru.ildar.schoolpoint.assessment.domain.AnswerFeedbackMode.IMMEDIATE,
                Instant.now());
    }

    private QuestionVersionResponse makeInputVersion(
            UUID versionId, InputQuestionContent content) {
        return new QuestionVersionResponse(
                versionId, 1, "Title", "Fill in:", "",
                "INPUT", 1, 5, null,
                "PUBLISHED", "GLOBAL", null, null, null,
                1L, List.of(), List.of(), content, null,
                ru.ildar.schoolpoint.assessment.domain.AnswerFeedbackMode.IMMEDIATE,
                Instant.now());
    }

    @Nested
    @DisplayName("Choice Questions")
    class ChoiceQuestions {

        @Test
        @DisplayName("TEACHER export includes correct indices")
        void teacherExportIncludesCorrectIndices() {
            Exercise exercise = makeExercise("Test", "Desc", ExerciseType.QUIZ);

            UUID versionId = UUID.randomUUID();
            var options = List.of(
                    new QuestionOptionResponse(UUID.randomUUID(), "A", false, 1),
                    new QuestionOptionResponse(UUID.randomUUID(), "B", true, 2),
                    new QuestionOptionResponse(UUID.randomUUID(), "C", false, 3));

            QuestionVersionResponse version = makeChoiceVersion(versionId, "Q1?", options);
            QuestionResponse qr = new QuestionResponse(
                    UUID.randomUUID(), 1L, 1L, version, null, null,
                    Instant.now(), Instant.now(), 1L, List.of());

            ExportDocumentResponse doc = service.toExportDocument(exercise, List.of(qr), ExportAudience.TEACHER);

            assertThat(doc).isInstanceOf(ExportDocumentResponse.ExerciseDocument.class);
            var exerciseDoc = (ExportDocumentResponse.ExerciseDocument) doc;
            assertThat(exerciseDoc.questions()).hasSize(1);

            var q = (ExportQuestionResponse.ChoiceQuestion) exerciseDoc.questions().get(0);
            assertThat(q.correctIndices()).containsExactly(1);
            assertThat(q.options()).hasSize(3);
        }

        @Test
        @DisplayName("STUDENT export falls back to currentVersion when no published version")
        void studentExportSkipsUnpublishedQuestion() {
            Exercise exercise = makeExercise("Test", "Desc", ExerciseType.QUIZ);

            UUID versionId = UUID.randomUUID();
            var options = List.of(
                    new QuestionOptionResponse(UUID.randomUUID(), "A", false, 1),
                    new QuestionOptionResponse(UUID.randomUUID(), "B", true, 2));

            QuestionVersionResponse version = makeChoiceVersion(versionId, "Q1?", options);
            QuestionResponse qr = new QuestionResponse(
                    UUID.randomUUID(), 1L, 1L, version, null, null,
                    Instant.now(), Instant.now(), 1L, List.of());

            ExportDocumentResponse doc = service.toExportDocument(exercise, List.of(qr), ExportAudience.STUDENT);

            var exerciseDoc = (ExportDocumentResponse.ExerciseDocument) doc;
            // Service falls back to currentVersion for STUDENT when publishedVersion is null
            assertThat(exerciseDoc.questions()).hasSize(1);
            var q = (ExportQuestionResponse.ChoiceQuestion) exerciseDoc.questions().get(0);
            assertThat(q.correctIndices()).isNull();
        }

        @Test
        @DisplayName("STUDENT export uses published version, excludes correct indices")
        void studentExportUsesPublishedVersion() {
            Exercise exercise = makeExercise("Test", "Desc", ExerciseType.QUIZ);

            var draftOptions = List.of(
                    new QuestionOptionResponse(UUID.randomUUID(), "A", false, 1),
                    new QuestionOptionResponse(UUID.randomUUID(), "B-draft", true, 2));
            var publishedOptions = List.of(
                    new QuestionOptionResponse(UUID.randomUUID(), "A", false, 1),
                    new QuestionOptionResponse(UUID.randomUUID(), "B-pub", false, 2));

            QuestionVersionResponse draftVersion = makeChoiceVersion(
                    UUID.randomUUID(), "Q1 draft?", draftOptions);
            QuestionVersionResponse publishedVersion = makeChoiceVersion(
                    UUID.randomUUID(), "Q1?", publishedOptions);

            QuestionResponse qr = new QuestionResponse(
                    UUID.randomUUID(), 1L, 1L, draftVersion, publishedVersion, null,
                    Instant.now(), Instant.now(), 1L, List.of());

            ExportDocumentResponse doc = service.toExportDocument(exercise, List.of(qr), ExportAudience.STUDENT);

            var exerciseDoc = (ExportDocumentResponse.ExerciseDocument) doc;
            assertThat(exerciseDoc.questions()).hasSize(1);

            var q = (ExportQuestionResponse.ChoiceQuestion) exerciseDoc.questions().get(0);
            assertThat(q.options()).hasSize(2);
            assertThat(q.options().get(1).text()).isEqualTo("B-pub");
            assertThat(q.correctIndices()).isNull();
        }
    }

    @Nested
    @DisplayName("Open Questions")
    class OpenQuestions {

        @Test
        @DisplayName("TEACHER export includes correct answer")
        void teacherExportIncludesCorrectAnswer() {
            Exercise exercise = makeExercise("Test", null, ExerciseType.TASK);

            UUID versionId = UUID.randomUUID();
            QuestionVersionResponse version = makeOpenVersion(versionId, "What is 2+2?", "4");
            QuestionResponse qr = new QuestionResponse(
                    UUID.randomUUID(), 1L, 1L, version, null, null,
                    Instant.now(), Instant.now(), 1L, List.of());

            ExportDocumentResponse doc = service.toExportDocument(exercise, List.of(qr), ExportAudience.TEACHER);

            var exerciseDoc = (ExportDocumentResponse.ExerciseDocument) doc;
            var q = (ExportQuestionResponse.OpenQuestion) exerciseDoc.questions().get(0);
            assertThat(q.correctAnswer()).isEqualTo("4");
        }

        @Test
        @DisplayName("STUDENT export falls back to currentVersion for open question with no published version")
        void studentExportSkipsUnpublishedOpenQuestion() {
            Exercise exercise = makeExercise("Test", null, ExerciseType.TASK);

            UUID versionId = UUID.randomUUID();
            QuestionVersionResponse version = makeOpenVersion(versionId, "What is 2+2?", "4");
            QuestionResponse qr = new QuestionResponse(
                    UUID.randomUUID(), 1L, 1L, version, null, null,
                    Instant.now(), Instant.now(), 1L, List.of());

            ExportDocumentResponse doc = service.toExportDocument(exercise, List.of(qr), ExportAudience.STUDENT);

            var exerciseDoc = (ExportDocumentResponse.ExerciseDocument) doc;
            assertThat(exerciseDoc.questions()).hasSize(1);
            var q = (ExportQuestionResponse.OpenQuestion) exerciseDoc.questions().get(0);
            assertThat(q.correctAnswer()).isNull();
        }

        @Test
        @DisplayName("STUDENT export uses published version, excludes correct answer")
        void studentExportUsesPublishedOpenVersion() {
            Exercise exercise = makeExercise("Test", null, ExerciseType.TASK);

            QuestionVersionResponse draftVersion = makeOpenVersion(
                    UUID.randomUUID(), "What is 2+2? draft", "4");
            QuestionVersionResponse publishedVersion = makeOpenVersion(
                    UUID.randomUUID(), "What is 2+2?", "4");

            QuestionResponse qr = new QuestionResponse(
                    UUID.randomUUID(), 1L, 1L, draftVersion, publishedVersion, null,
                    Instant.now(), Instant.now(), 1L, List.of());

            ExportDocumentResponse doc = service.toExportDocument(exercise, List.of(qr), ExportAudience.STUDENT);

            var exerciseDoc = (ExportDocumentResponse.ExerciseDocument) doc;
            var q = (ExportQuestionResponse.OpenQuestion) exerciseDoc.questions().get(0);
            assertThat(q.correctAnswer()).isNull();
        }
    }

    @Nested
    @DisplayName("Input Questions")
    class InputQuestions {

        @Test
        @DisplayName("TEACHER export includes correct answers by placeholder")
        void teacherExportIncludesCorrectAnswers() {
            Exercise exercise = makeExercise("Test", null, ExerciseType.QUIZ);

            var content = new InputQuestionContent(
                    List.of(new InputContentElement("TEXT", "Capital: ", null, null),
                            new InputContentElement("INPUT", null, "inp_1", null)),
                    List.of(new InputDefinition("inp_1", InputType.TEXT,
                            List.of("Moscow"), false)));

            UUID versionId = UUID.randomUUID();
            QuestionVersionResponse version = makeInputVersion(versionId, content);
            QuestionResponse qr = new QuestionResponse(
                    UUID.randomUUID(), 1L, 1L, version, null, null,
                    Instant.now(), Instant.now(), 1L, List.of());

            ExportDocumentResponse doc = service.toExportDocument(exercise, List.of(qr), ExportAudience.TEACHER);

            var exerciseDoc = (ExportDocumentResponse.ExerciseDocument) doc;
            var q = (ExportQuestionResponse.InputQuestion) exerciseDoc.questions().get(0);
            assertThat(q.correctAnswersByPlaceholder()).containsEntry("inp_1", "Moscow");
        }

        @Test
        @DisplayName("STUDENT export falls back to currentVersion for input question with no published version")
        void studentExportSkipsUnpublishedInputQuestion() {
            Exercise exercise = makeExercise("Test", null, ExerciseType.QUIZ);

            var content = new InputQuestionContent(
                    List.of(new InputContentElement("INPUT", null, "inp_1", null)),
                    List.of(new InputDefinition("inp_1", InputType.TEXT,
                            List.of("Moscow"), false)));

            UUID versionId = UUID.randomUUID();
            QuestionVersionResponse version = makeInputVersion(versionId, content);
            QuestionResponse qr = new QuestionResponse(
                    UUID.randomUUID(), 1L, 1L, version, null, null,
                    Instant.now(), Instant.now(), 1L, List.of());

            ExportDocumentResponse doc = service.toExportDocument(exercise, List.of(qr), ExportAudience.STUDENT);

            var exerciseDoc = (ExportDocumentResponse.ExerciseDocument) doc;
            assertThat(exerciseDoc.questions()).hasSize(1);
            var q = (ExportQuestionResponse.InputQuestion) exerciseDoc.questions().get(0);
            assertThat(q.correctAnswersByPlaceholder()).isNull();
        }

        @Test
        @DisplayName("STUDENT export uses published version, excludes correct answers")
        void studentExportUsesPublishedInputVersion() {
            Exercise exercise = makeExercise("Test", null, ExerciseType.QUIZ);

            var content = new InputQuestionContent(
                    List.of(new InputContentElement("INPUT", null, "inp_1", null)),
                    List.of(new InputDefinition("inp_1", InputType.TEXT,
                            List.of("Moscow"), false)));

            UUID versionId = UUID.randomUUID();
            QuestionVersionResponse draftVersion = makeInputVersion(versionId, content);
            QuestionVersionResponse publishedVersion = makeInputVersion(versionId, content);

            QuestionResponse qr = new QuestionResponse(
                    UUID.randomUUID(), 1L, 1L, draftVersion, publishedVersion, null,
                    Instant.now(), Instant.now(), 1L, List.of());

            ExportDocumentResponse doc = service.toExportDocument(exercise, List.of(qr), ExportAudience.STUDENT);

            var exerciseDoc = (ExportDocumentResponse.ExerciseDocument) doc;
            var q = (ExportQuestionResponse.InputQuestion) exerciseDoc.questions().get(0);
            assertThat(q.correctAnswersByPlaceholder()).isNull();
        }
    }

    @Nested
    @DisplayName("Exercise Metadata")
    class ExerciseMetadata {

        @Test
        @DisplayName("maps exercise metadata correctly")
        void mapsMetadataCorrectly() {
            Exercise exercise = makeExercise("Math Test", "Basic math", ExerciseType.QUIZ);

            ExportDocumentResponse doc = service.toExportDocument(exercise, List.of(), ExportAudience.STUDENT);

            var exerciseDoc = (ExportDocumentResponse.ExerciseDocument) doc;
            assertThat(exerciseDoc.title()).isEqualTo("Math Test");
            assertThat(exerciseDoc.description()).isEqualTo("Basic math");
            assertThat(exerciseDoc.exerciseType()).isEqualTo("QUIZ");
            assertThat(exerciseDoc.questions()).isEmpty();
        }

        @Test
        @DisplayName("skips questions without versions")
        void skipsQuestionsWithoutVersions() {
            Exercise exercise = makeExercise("Test", null, ExerciseType.QUIZ);

            QuestionResponse qr = new QuestionResponse(
                    UUID.randomUUID(), 1L, 1L, null, null, null,
                    Instant.now(), Instant.now(), 1L, List.of());

            ExportDocumentResponse doc = service.toExportDocument(exercise, List.of(qr), ExportAudience.TEACHER);

            var exerciseDoc = (ExportDocumentResponse.ExerciseDocument) doc;
            assertThat(exerciseDoc.questions()).isEmpty();
        }

        @Test
        @DisplayName("numbers questions sequentially")
        void numbersQuestionsSequentially() {
            Exercise exercise = makeExercise("Test", null, ExerciseType.QUIZ);

            var v1 = makeChoiceVersion(UUID.randomUUID(), "Q1?",
                    List.of(new QuestionOptionResponse(UUID.randomUUID(), "A", true, 1)));
            var v2 = makeChoiceVersion(UUID.randomUUID(), "Q2?",
                    List.of(new QuestionOptionResponse(UUID.randomUUID(), "B", true, 1)));

            QuestionResponse qr1 = new QuestionResponse(
                    UUID.randomUUID(), 1L, 1L, v1, null, null,
                    Instant.now(), Instant.now(), 1L, List.of());
            QuestionResponse qr2 = new QuestionResponse(
                    UUID.randomUUID(), 1L, 1L, v2, null, null,
                    Instant.now(), Instant.now(), 1L, List.of());

            ExportDocumentResponse doc = service.toExportDocument(exercise, List.of(qr1, qr2), ExportAudience.TEACHER);

            var exerciseDoc = (ExportDocumentResponse.ExerciseDocument) doc;
            assertThat(exerciseDoc.questions()).hasSize(2);
            assertThat(((ExportQuestionResponse.ChoiceQuestion) exerciseDoc.questions().get(0)).index()).isEqualTo(1);
            assertThat(((ExportQuestionResponse.ChoiceQuestion) exerciseDoc.questions().get(1)).index()).isEqualTo(2);
        }
    }
}
