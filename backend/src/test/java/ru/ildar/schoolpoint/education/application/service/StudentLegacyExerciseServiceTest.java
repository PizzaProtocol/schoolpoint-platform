package ru.ildar.schoolpoint.education.application.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputContentElement;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputDefinition;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputQuestionContent;
import ru.ildar.schoolpoint.assessment.application.service.InputQuestionAnswerService;
import ru.ildar.schoolpoint.assessment.application.service.QuestionAuthorizationService;
import ru.ildar.schoolpoint.assessment.application.service.SimpleValueQuestionAnswerService;
import ru.ildar.schoolpoint.assessment.domain.AnswerFeedbackMode;
import ru.ildar.schoolpoint.assessment.domain.AssessmentQuestionRepository;
import ru.ildar.schoolpoint.assessment.domain.InputType;
import ru.ildar.schoolpoint.assessment.domain.QuestionEntity;
import ru.ildar.schoolpoint.assessment.domain.QuestionOptionEntity;
import ru.ildar.schoolpoint.assessment.domain.QuestionType;
import ru.ildar.schoolpoint.assessment.domain.QuestionVersionEntity;
import ru.ildar.schoolpoint.assessment.domain.QuestionVersionRepository;
import ru.ildar.schoolpoint.assessment.domain.TaskEntity;
import ru.ildar.schoolpoint.common.auth.CurrentUserProvider;
import ru.ildar.schoolpoint.context.SchoolContext;
import ru.ildar.schoolpoint.education.application.dto.student.StudentLegacyActivityQuestionsResponse;
import ru.ildar.schoolpoint.education.application.dto.student.StudentLegacyQuestionResponse;
import ru.ildar.schoolpoint.education.application.port.out.ExercisePersistencePort;
import ru.ildar.schoolpoint.education.domain.model.Activity;
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.education.domain.model.ExerciseStatus;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationActivityRepository;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("StudentLegacyExerciseService: student view of legacy Activity questions")
class StudentLegacyExerciseServiceTest {

    private static final Long ACTIVITY_ID = 800L;
    private static final Long EXERCISE_ID = 900L;
    private static final Long STUDENT_ID = 42L;

    @Mock
    private EducationActivityRepository activityRepository;
    @Mock
    private ExercisePersistencePort exerciseRepository;
    @Mock
    private AssessmentQuestionRepository questionRepository;
    @Mock
    private QuestionVersionRepository questionVersionRepository;
    @Mock
    private QuestionAuthorizationService authorizationService;
    @Mock
    private InputQuestionAnswerService inputQuestionAnswerService;
    @Mock
    private SimpleValueQuestionAnswerService simpleValueQuestionAnswerService;
    @Mock
    private CurrentUserProvider currentUserProvider;
    @Mock
    private SchoolContext schoolContext;

    private StudentLegacyExerciseService service;

    @BeforeEach
    void setUp() {
        service = new StudentLegacyExerciseService(
                activityRepository,
                exerciseRepository,
                questionRepository,
                questionVersionRepository,
                authorizationService,
                inputQuestionAnswerService,
                simpleValueQuestionAnswerService,
                currentUserProvider,
                schoolContext);
    }

    @Test
    @DisplayName("EXPRESSION question reaches the student list with its condition and no correct answer")
    void expressionQuestionIsExposedWithoutCorrectAnswer() throws Exception {
        UUID questionId = UUID.randomUUID();
        QuestionVersionEntity version = question(
                questionId, QuestionType.EXPRESSION, "Simplify 4/6", "Simplify the fraction.", "2/3");

        stubLegacyActivity(List.of(version));

        StudentLegacyActivityQuestionsResponse response =
                service.getLegacyActivityQuestions(ACTIVITY_ID, 1L, 2L);

        assertThat(response.questions()).hasSize(1);
        StudentLegacyQuestionResponse question = response.questions().get(0);
        assertThat(question.questionType()).isEqualTo(QuestionType.EXPRESSION);
        assertThat(question.questionText()).isEqualTo("Simplify 4/6");
        assertThat(question.content()).hasSize(1);
        assertThat(question.content().get(0).type()).isEqualTo("INPUT");
        assertThat(question.content().get(0).id()).isEqualTo("answer");
        assertThat(question.inputs()).hasSize(1);
        assertThat(question.inputs().get(0).id()).isEqualTo("answer");

        String json = new ObjectMapper().writeValueAsString(question);
        assertThat(json).contains("Simplify 4/6").doesNotContain("2/3");
    }

    @Test
    @DisplayName("SHORT_TEXT, NUMBER and INPUT questions keep their existing student DTOs")
    void existingQuestionTypesAreUnchanged() {
        UUID shortTextId = UUID.randomUUID();
        UUID numberId = UUID.randomUUID();
        UUID inputId = UUID.randomUUID();
        QuestionVersionEntity shortText = question(
                shortTextId, QuestionType.SHORT_TEXT, "Capital of France?", "Short explanation", "Paris");
        QuestionVersionEntity number = question(
                numberId, QuestionType.NUMBER, "2 + 2 = ?", "Number explanation", "4");
        QuestionVersionEntity input = question(
                inputId, QuestionType.INPUT, "Input stem", "Input explanation", "ignored");
        when(inputQuestionAnswerService.parseContentForStudent(input)).thenReturn(
                new InputQuestionContent(
                        List.of(
                                new InputContentElement("TEXT", "2 + ", null, null),
                                new InputContentElement("INPUT", null, "input_1", null)),
                        List.of(new InputDefinition("input_1", InputType.NUMBER, List.of("2"), false))));

        stubLegacyActivity(List.of(shortText, number, input));

        StudentLegacyActivityQuestionsResponse response =
                service.getLegacyActivityQuestions(ACTIVITY_ID, 1L, 2L);

        assertThat(response.questions()).hasSize(3);
        assertThat(response.questions().get(0).questionType()).isEqualTo(QuestionType.SHORT_TEXT);
        assertThat(response.questions().get(0).questionText()).isEqualTo("Capital of France?");
        assertThat(response.questions().get(0).content()).isEmpty();
        assertThat(response.questions().get(1).questionType()).isEqualTo(QuestionType.NUMBER);
        assertThat(response.questions().get(1).questionText()).isEqualTo("2 + 2 = ?");
        assertThat(response.questions().get(2).questionType()).isEqualTo(QuestionType.INPUT);
        assertThat(response.questions().get(2).content()).hasSize(2);
        assertThat(response.questions().get(2).inputs()).hasSize(1);
        assertThat(response.questions().get(2).inputs().get(0).id()).isEqualTo("input_1");
    }

    private QuestionVersionEntity question(UUID questionId, QuestionType type,
                                           String condition, String explanation, String correctAnswerText) {
        QuestionVersionEntity version = mock(QuestionVersionEntity.class);
        TaskEntity task = mock(TaskEntity.class);
        QuestionOptionEntity correctOption = mock(QuestionOptionEntity.class);

        lenient().when(version.getId()).thenReturn(UUID.randomUUID());
        lenient().when(version.getQuestionText()).thenReturn(condition);
        lenient().when(version.getQuestionType()).thenReturn(type);
        lenient().when(version.getPoints()).thenReturn(10);
        lenient().when(version.getAnswerFeedbackMode()).thenReturn(AnswerFeedbackMode.IMMEDIATE);
        lenient().when(version.getTasks()).thenReturn(List.of(task));
        lenient().when(task.getPosition()).thenReturn(1);
        lenient().when(task.getContent()).thenReturn(condition);
        lenient().when(task.getGeneralExplanation()).thenReturn(explanation);
        // The correct answer exists in the live task options but must not be read by this service.
        lenient().when(task.getOptions()).thenReturn(List.of(correctOption));
        lenient().when(correctOption.isCorrect()).thenReturn(true);
        lenient().when(correctOption.getText()).thenReturn(correctAnswerText);
        return version;
    }

    private void stubLegacyActivity(List<QuestionVersionEntity> versions) {
        Activity activity = mock(Activity.class);
        Exercise exercise = mock(Exercise.class);

        when(activityRepository.findByIdAndLessonIdAndIsDeletedFalse(ACTIVITY_ID, 2L))
                .thenReturn(Optional.of(activity));
        when(activity.getExerciseReferenceId()).thenReturn(null);
        when(activity.getExerciseId()).thenReturn(EXERCISE_ID);
        when(exerciseRepository.findByIdAndSchoolId(eq(EXERCISE_ID), any()))
                .thenReturn(Optional.of(exercise));
        when(exercise.getStatus()).thenReturn(ExerciseStatus.PUBLISHED);
        when(exercise.getTitle()).thenReturn("Exercise");
        when(schoolContext.getCurrent()).thenReturn(Optional.empty());
        when(currentUserProvider.getCurrentUserId()).thenReturn(STUDENT_ID);

        List<QuestionEntity> questions = versions.stream()
                .map(version -> {
                    QuestionEntity entity = mock(QuestionEntity.class);
                    when(entity.getPublishedVersion()).thenReturn(Optional.of(version));
                    return entity;
                })
                .toList();
        when(questionRepository.findByExerciseIdAndIsDeletedFalse(EXERCISE_ID)).thenReturn(questions);
    }
}
