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
import ru.ildar.schoolpoint.assessment.application.service.SentenceTokenShuffler;
import ru.ildar.schoolpoint.education.application.dto.student.StudentSnapshotOptionResponse;
import ru.ildar.schoolpoint.education.application.dto.student.StudentSnapshotQuestionResponse;
import ru.ildar.schoolpoint.education.application.dto.student.StudentSnapshotTaskResponse;
import ru.ildar.schoolpoint.education.domain.model.Activity;
import ru.ildar.schoolpoint.education.domain.model.ExerciseReference;
import ru.ildar.schoolpoint.education.domain.model.ExerciseSnapshotV2;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationActivityRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ExerciseReferenceRepository;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("StudentExerciseSnapshotService: Snapshot V2 → student view")
class StudentExerciseSnapshotServiceV2Test {

    private static final Long REF_ID = 700L;
    private static final Long ACTIVITY_ID = 800L;
    private static final Long EXERCISE_ID = 900L;

    @Mock
    private EducationActivityRepository activityRepository;
    @Mock
    private EducationLessonRepository lessonRepository;
    @Mock
    private ExerciseReferenceRepository exerciseReferenceRepository;
    @Mock
    private SentenceTokenShuffler sentenceTokenShuffler;

    private final ObjectMapper objectMapper = new ObjectMapper();
    private StudentExerciseSnapshotService service;

    @BeforeEach
    void setUp() {
        service = new StudentExerciseSnapshotService(
                activityRepository,
                lessonRepository,
                exerciseReferenceRepository,
                objectMapper,
                sentenceTokenShuffler);
    }

    @Test
    @DisplayName("getQuestionFromSnapshot maps full V2 structure; correct flags and task explanations stay in raw snapshot only")
    void getQuestionFromSnapshot_mapsFullV2Structure() throws Exception {
        UUID questionId = UUID.randomUUID();
        UUID task1Id = UUID.randomUUID();
        UUID task2Id = UUID.randomUUID();
        UUID option1Id = UUID.randomUUID();
        UUID option2Id = UUID.randomUUID();
        UUID option3Id = UUID.randomUUID();
        UUID option4Id = UUID.randomUUID();

        ExerciseSnapshotV2.OptionSnapshot option1 = new ExerciseSnapshotV2.OptionSnapshot(option1Id, "42", true, 1);
        ExerciseSnapshotV2.OptionSnapshot option2 = new ExerciseSnapshotV2.OptionSnapshot(option2Id, "43", false, 2);
        ExerciseSnapshotV2.OptionSnapshot option3 = new ExerciseSnapshotV2.OptionSnapshot(option3Id, "four", true, 1);
        ExerciseSnapshotV2.OptionSnapshot option4 = new ExerciseSnapshotV2.OptionSnapshot(option4Id, "five", false, 2);

        ExerciseSnapshotV2.TaskSnapshot task1 = new ExerciseSnapshotV2.TaskSnapshot(
                task1Id, 1, "SINGLE_CHOICE", "Task 1 stem", null,
                "General explanation 1", "Step-by-step 1", List.of(option1, option2));
        ExerciseSnapshotV2.TaskSnapshot task2 = new ExerciseSnapshotV2.TaskSnapshot(
                task2Id, 2, "MULTIPLE_CHOICE", "Task 2 stem", null,
                "General explanation 2", "Step-by-step 2", List.of(option3, option4));

        ExerciseSnapshotV2.QuestionSnapshotV2 question = new ExerciseSnapshotV2.QuestionSnapshotV2(
                questionId, "V2 Question", "What is 2+2?", "Question explanation",
                "MULTIPLE_CHOICE", 3, 10, null,
                List.of(task1, task2), List.of(option1, option2));

        ExerciseSnapshotV2 snapshot = new ExerciseSnapshotV2(
                ExerciseSnapshotV2.CURRENT_VERSION,
                EXERCISE_ID,
                "EX-V2-FULL",
                "V2 Exercise",
                null, null, null, null, null, null, null, null,
                null, List.of(), List.of(), List.of(),
                List.of(question),
                new ExerciseSnapshotV2.StatsSnapshot(1, 10, 3.0)
        );
        String snapshotJson = objectMapper.writeValueAsString(snapshot);

        ExerciseReference reference = mock(ExerciseReference.class);
        when(reference.isDeleted()).thenReturn(false);
        when(reference.getActivityId()).thenReturn(ACTIVITY_ID);
        when(reference.getSnapshotSchemaVersion()).thenReturn(ExerciseSnapshotV2.CURRENT_VERSION);
        when(reference.getSnapshot()).thenReturn(snapshotJson);
        when(exerciseReferenceRepository.findById(REF_ID)).thenReturn(Optional.of(reference));

        Activity activity = mock(Activity.class);
        when(activityRepository.findByIdAndIsDeletedFalse(ACTIVITY_ID)).thenReturn(Optional.of(activity));

        StudentSnapshotQuestionResponse result = service.getQuestionFromSnapshot(REF_ID, questionId);

        // Question
        assertThat(result).isNotNull();
        assertThat(result.exerciseReferenceId()).isEqualTo(REF_ID);
        assertThat(result.questionId()).isEqualTo(questionId);
        assertThat(result.title()).isEqualTo("V2 Question");
        assertThat(result.questionText()).isEqualTo("What is 2+2?");
        assertThat(result.questionType()).isEqualTo("MULTIPLE_CHOICE");
        assertThat(result.difficultyLevel()).isEqualTo(3);
        assertThat(result.points()).isEqualTo(10);

        // Question-level V1-compatible options: text and orderNumber survive sanitization
        assertThat(result.options()).extracting(StudentSnapshotOptionResponse::id)
                .containsExactly(option1Id, option2Id);
        assertThat(result.options()).extracting(StudentSnapshotOptionResponse::text)
                .containsExactly("42", "43");
        assertThat(result.options()).extracting(StudentSnapshotOptionResponse::orderNumber)
                .containsExactly(1, 2);

        // Tasks
        assertThat(result.tasks()).hasSize(2);

        StudentSnapshotTaskResponse studentTask1 = result.tasks().get(0);
        assertThat(studentTask1.taskId()).isEqualTo(task1Id);
        assertThat(studentTask1.position()).isEqualTo(1);
        assertThat(studentTask1.taskType()).isEqualTo("SINGLE_CHOICE");
        assertThat(studentTask1.content()).isEqualTo("Task 1 stem");
        assertThat(studentTask1.options()).extracting(StudentSnapshotOptionResponse::id)
                .containsExactly(option1Id, option2Id);
        assertThat(studentTask1.options()).extracting(StudentSnapshotOptionResponse::text)
                .containsExactly("42", "43");
        assertThat(studentTask1.options()).extracting(StudentSnapshotOptionResponse::orderNumber)
                .containsExactly(1, 2);

        StudentSnapshotTaskResponse studentTask2 = result.tasks().get(1);
        assertThat(studentTask2.taskId()).isEqualTo(task2Id);
        assertThat(studentTask2.position()).isEqualTo(2);
        assertThat(studentTask2.taskType()).isEqualTo("MULTIPLE_CHOICE");
        assertThat(studentTask2.content()).isEqualTo("Task 2 stem");
        assertThat(studentTask2.options()).extracting(StudentSnapshotOptionResponse::id)
                .containsExactly(option3Id, option4Id);
        assertThat(studentTask2.options()).extracting(StudentSnapshotOptionResponse::text)
                .containsExactly("four", "five");
        assertThat(studentTask2.options()).extracting(StudentSnapshotOptionResponse::orderNumber)
                .containsExactly(1, 2);

        // Correct flags and per-task explanations are present in the raw V2 snapshot,
        // but intentionally absent from the student-safe DTO.
        ExerciseSnapshotV2 raw = (ExerciseSnapshotV2) service.getRawSnapshot(REF_ID);
        assertThat(raw.questions().get(0).tasks().get(0).options())
                .extracting(ExerciseSnapshotV2.OptionSnapshot::isCorrect)
                .containsExactly(true, false);
        assertThat(raw.questions().get(0).tasks().get(1).options())
                .extracting(ExerciseSnapshotV2.OptionSnapshot::isCorrect)
                .containsExactly(true, false);
        assertThat(raw.questions().get(0).tasks().get(0).generalExplanation())
                .isEqualTo("General explanation 1");
        assertThat(raw.questions().get(0).tasks().get(0).stepByStepSolution())
                .isEqualTo("Step-by-step 1");
        assertThat(raw.questions().get(0).tasks().get(1).generalExplanation())
                .isEqualTo("General explanation 2");
        assertThat(raw.questions().get(0).tasks().get(1).stepByStepSolution())
                .isEqualTo("Step-by-step 2");
    }
}
