package ru.ildar.schoolpoint.education.application.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.assessment.domain.QuestionEntity;
import ru.ildar.schoolpoint.assessment.domain.QuestionOptionEntity;
import ru.ildar.schoolpoint.assessment.domain.QuestionStatus;
import ru.ildar.schoolpoint.assessment.domain.QuestionType;
import ru.ildar.schoolpoint.assessment.domain.QuestionVersionEntity;
import ru.ildar.schoolpoint.education.domain.model.*;
import ru.ildar.schoolpoint.education.infrastructure.repository.*;
import ru.ildar.schoolpoint.subject_dictionary.entity.SubjectEntity;
import ru.ildar.schoolpoint.subjects.repository.SubjectRepository;

import java.util.Collections;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * Unit tests for {@link ExerciseSnapshotFactory}.
 *
 * <p>Verifies:
 * <ul>
 *   <li>Snapshot contains all exercise metadata</li>
 *   <li>Subject and topics are denormalized with names</li>
 *   <li>Questions are captured from PUBLISHED or CURRENT version</li>
 *   <li>Stats are computed correctly</li>
 *   <li>Empty collections are handled gracefully</li>
 * </ul>
 */
@ExtendWith(MockitoExtension.class)
@DisplayName("ExerciseSnapshotFactory")
class ExerciseSnapshotFactoryTest {

    @Mock
    private SubjectRepository subjectRepository;
    @Mock
    private EducationTopicRepository educationTopicRepository;
    @Mock
    private ExerciseTopicRepository exerciseTopicRepository;
    @Mock
    private ExerciseGradeRepository exerciseGradeRepository;
    @Mock
    private ExerciseTagRepository exerciseTagRepository;
    @Mock
    private com.fasterxml.jackson.databind.ObjectMapper objectMapper;

    @InjectMocks
    private ExerciseSnapshotFactory exerciseSnapshotFactory;

    private static final Long EXERCISE_ID = 1L;
    private static final Long SUBJECT_ID = 10L;
    private static final Long TOPIC_ID = 20L;
    private static final Long GRADE_ID = 30L;
    private static final UUID TAG_ID = UUID.randomUUID();

    @BeforeEach
    void setUp() {
        // Default stubs for empty collections
        when(exerciseTopicRepository.findTopicIdsByExerciseId(anyLong())).thenReturn(Collections.emptyList());
        when(exerciseGradeRepository.findGradeIdsByExerciseId(anyLong())).thenReturn(Collections.emptyList());
        when(exerciseTagRepository.findTagIdsByExerciseId(anyLong())).thenReturn(Collections.emptyList());
    }

    @Test
    @DisplayName("buildSnapshot: captures exercise metadata correctly")
    void buildSnapshot_capturesExerciseMetadata() {
        Exercise exercise = createExercise();
        when(exercise.getQuestions()).thenReturn(Collections.emptyList());

        ExerciseSnapshotV1 snapshot = exerciseSnapshotFactory.buildSnapshot(exercise);

        assertThat(snapshot.schemaVersion()).isEqualTo(ExerciseSnapshotV1.CURRENT_VERSION);
        assertThat(snapshot.exerciseId()).isEqualTo(EXERCISE_ID);
        assertThat(snapshot.code()).isEqualTo("EX-001");
        assertThat(snapshot.title()).isEqualTo("Test Exercise");
        assertThat(snapshot.description()).isEqualTo("Test description");
        assertThat(snapshot.exerciseType()).isEqualTo(ExerciseType.QUIZ.name());
        assertThat(snapshot.status()).isEqualTo(ExerciseStatus.PUBLISHED.name());
        assertThat(snapshot.basePoints()).isEqualTo(10);
        assertThat(snapshot.estimatedTimeMinutes()).isEqualTo(30);
    }

    @Test
    @DisplayName("buildSnapshot: denormalizes subject name")
    void buildSnapshot_denormalizesSubject() {
        Exercise exercise = createExerciseWithSubject(SUBJECT_ID);

        SubjectEntity subject = mock(SubjectEntity.class);
        when(subject.getId()).thenReturn(SUBJECT_ID);
        when(subject.getName()).thenReturn("Mathematics");

        when(subjectRepository.findById(SUBJECT_ID)).thenReturn(Optional.of(subject));

        ExerciseSnapshotV1 snapshot = exerciseSnapshotFactory.buildSnapshot(exercise);

        assertThat(snapshot.subject()).isNotNull();
        assertThat(snapshot.subject().id()).isEqualTo(SUBJECT_ID);
        assertThat(snapshot.subject().name()).isEqualTo("Mathematics");
    }

    @Test
    @DisplayName("buildSnapshot: denormalizes topic names")
    void buildSnapshot_denormalizesTopics() {
        Exercise exercise = createExercise();

        when(exerciseTopicRepository.findTopicIdsByExerciseId(EXERCISE_ID))
                .thenReturn(List.of(TOPIC_ID));

        Topic topic = mock(Topic.class);
        when(topic.getId()).thenReturn(TOPIC_ID);
        when(topic.getTitle()).thenReturn("Algebra");

        when(educationTopicRepository.findAllById(List.of(TOPIC_ID)))
                .thenReturn(List.of(topic));

        ExerciseSnapshotV1 snapshot = exerciseSnapshotFactory.buildSnapshot(exercise);

        assertThat(snapshot.topics()).hasSize(1);
        assertThat(snapshot.topics().get(0).id()).isEqualTo(TOPIC_ID);
        assertThat(snapshot.topics().get(0).name()).isEqualTo("Algebra");
    }

    @Test
    @DisplayName("buildSnapshot: captures grade IDs and tag IDs")
    void buildSnapshot_capturesGradeAndTagIds() {
        Exercise exercise = createExercise();

        when(exerciseGradeRepository.findGradeIdsByExerciseId(EXERCISE_ID))
                .thenReturn(List.of(GRADE_ID));
        when(exerciseTagRepository.findTagIdsByExerciseId(EXERCISE_ID))
                .thenReturn(List.of(TAG_ID));

        ExerciseSnapshotV1 snapshot = exerciseSnapshotFactory.buildSnapshot(exercise);

        assertThat(snapshot.gradeIds()).containsExactly(GRADE_ID);
        assertThat(snapshot.tagIds()).containsExactly(TAG_ID);
    }

    @Test
    @DisplayName("buildSnapshot: snapshots questions from PUBLISHED version")
    void buildSnapshot_snapshotsQuestions() {
        Exercise exercise = createExercise();

        QuestionEntity question = createQuestion();
        when(exercise.getQuestions()).thenReturn(List.of(question));

        ExerciseSnapshotV1 snapshot = exerciseSnapshotFactory.buildSnapshot(exercise);

        assertThat(snapshot.questions()).hasSize(1);
        ExerciseSnapshotV1.QuestionSnapshot qs = snapshot.questions().get(0);
        assertThat(qs.id()).isEqualTo(question.getId());
        assertThat(qs.title()).isEqualTo("Question 1");
        assertThat(qs.questionText()).isEqualTo("What is 2+2?");
        assertThat(qs.questionType()).isEqualTo(QuestionType.SINGLE_CHOICE.name());
        assertThat(qs.difficultyLevel()).isEqualTo(3);
        assertThat(qs.points()).isEqualTo(10);
        assertThat(qs.options()).hasSize(2);
    }

    @Test
    @DisplayName("buildSnapshot: computes stats correctly")
    void buildSnapshot_computesStats() {
        Exercise exercise = createExercise();

        QuestionEntity question1 = createQuestion();
        QuestionEntity question2 = createQuestion();
        when(exercise.getQuestions()).thenReturn(List.of(question1, question2));

        ExerciseSnapshotV1 snapshot = exerciseSnapshotFactory.buildSnapshot(exercise);

        assertThat(snapshot.stats()).isNotNull();
        assertThat(snapshot.stats().questionsCount()).isEqualTo(2);
        assertThat(snapshot.stats().totalPoints()).isEqualTo(20);
        assertThat(snapshot.stats().averageDifficultyLevel()).isEqualTo(3.0);
    }

    @Test
    @DisplayName("buildSnapshot: handles empty questions list")
    void buildSnapshot_handlesEmptyQuestions() {
        Exercise exercise = createExercise();
        when(exercise.getQuestions()).thenReturn(Collections.emptyList());

        ExerciseSnapshotV1 snapshot = exerciseSnapshotFactory.buildSnapshot(exercise);

        assertThat(snapshot.questions()).isEmpty();
        assertThat(snapshot.stats().questionsCount()).isEqualTo(0);
        assertThat(snapshot.stats().totalPoints()).isEqualTo(0);
        assertThat(snapshot.stats().averageDifficultyLevel()).isNull();
    }

    @Test
    @DisplayName("buildSnapshot: handles null subject")
    void buildSnapshot_handlesNullSubject() {
        Exercise exercise = createExerciseWithSubject(null);

        ExerciseSnapshotV1 snapshot = exerciseSnapshotFactory.buildSnapshot(exercise);

        assertThat(snapshot.subject()).isNull();
    }

    // ── Helper methods ──────────────────────────────────────────────────────

    private Exercise createExerciseWithSubject(Long subjectId) {
        Exercise exercise = createExercise();
        when(exercise.getSubjectId()).thenReturn(subjectId);
        return exercise;
    }

    private Exercise createExercise() {
        Exercise exercise = mock(Exercise.class);
        when(exercise.getId()).thenReturn(EXERCISE_ID);
        when(exercise.getCode()).thenReturn("EX-001");
        when(exercise.getTitle()).thenReturn("Test Exercise");
        when(exercise.getDescription()).thenReturn("Test description");
        when(exercise.getExerciseType()).thenReturn(ExerciseType.QUIZ);
        when(exercise.getStatus()).thenReturn(ExerciseStatus.PUBLISHED);
        when(exercise.getBasePoints()).thenReturn(10);
        when(exercise.getEstimatedTimeMinutes()).thenReturn(30);
        when(exercise.getPurpose()).thenReturn("practice");
        when(exercise.getLanguage()).thenReturn("ru");
        when(exercise.getVisibilityScope()).thenReturn(ru.ildar.schoolpoint.cmf.domain.enums.VisibilityScope.PUBLIC);
        when(exercise.getQuestions()).thenReturn(Collections.emptyList());
        return exercise;
    }

    private QuestionEntity createQuestion() {
        QuestionEntity question = mock(QuestionEntity.class);
        when(question.getId()).thenReturn(UUID.randomUUID());

        QuestionVersionEntity version = mock(QuestionVersionEntity.class);
        when(version.getTitle()).thenReturn("Question 1");
        when(version.getQuestionText()).thenReturn("What is 2+2?");
        when(version.getExplanation()).thenReturn("Basic arithmetic");
        when(version.getQuestionType()).thenReturn(QuestionType.SINGLE_CHOICE);
        when(version.getDifficultyLevel()).thenReturn(3);
        when(version.getPoints()).thenReturn(10);
        lenient().when(version.getContentJson()).thenReturn(null);

        QuestionOptionEntity option1 = mock(QuestionOptionEntity.class);
        when(option1.getId()).thenReturn(UUID.randomUUID());
        when(option1.getText()).thenReturn("4");
        when(option1.isCorrect()).thenReturn(true);
        when(option1.getOrderNumber()).thenReturn(1);

        QuestionOptionEntity option2 = mock(QuestionOptionEntity.class);
        when(option2.getId()).thenReturn(UUID.randomUUID());
        when(option2.getText()).thenReturn("5");
        when(option2.isCorrect()).thenReturn(false);
        when(option2.getOrderNumber()).thenReturn(2);

        when(version.getOptions()).thenReturn(List.of(option1, option2));

        when(question.getPublishedVersion()).thenReturn(Optional.of(version));
        lenient().when(question.getCurrentVersion()).thenReturn(Optional.empty());

        return question;
    }
}
