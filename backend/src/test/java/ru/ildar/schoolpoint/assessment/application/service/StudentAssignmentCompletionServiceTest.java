package ru.ildar.schoolpoint.assessment.application.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.assessment.domain.AssessmentQuestionRepository;
import ru.ildar.schoolpoint.assessment.domain.QuestionAttemptRepository;

@ExtendWith(MockitoExtension.class)
@DisplayName("StudentAssignmentCompletionService — завершение назначенной работы")
class StudentAssignmentCompletionServiceTest {

    private static final Long EXERCISE_ID = 42L;
    private static final Long STUDENT_ID = 7L;

    private static final UUID QUESTION_1 = UUID.fromString("11111111-1111-4111-8111-111111111111");
    private static final UUID QUESTION_2 = UUID.fromString("22222222-2222-4222-8222-222222222222");
    private static final UUID QUESTION_3 = UUID.fromString("33333333-3333-4333-8333-333333333333");

    @Mock
    private AssessmentQuestionRepository questionRepository;

    @Mock
    private QuestionAttemptRepository attemptRepository;

    private StudentAssignmentCompletionService service;

    @BeforeEach
    void setUp() {
        service = new StudentAssignmentCompletionService(questionRepository, attemptRepository);
    }

    private void workIs(List<UUID> questionIds) {
        when(questionRepository.findWorkQuestionIdsByExerciseId(EXERCISE_ID)).thenReturn(questionIds);
    }

    private void attempted(List<UUID> questionIds) {
        when(attemptRepository.findAttemptedQuestionIdsByStudentAndExercise(STUDENT_ID, EXERCISE_ID))
                .thenReturn(questionIds);
    }

    @Test
    @DisplayName("Незавершённая работа — ни один элемент не отвечен")
    void nothingAttempted_isNotCompleted() {
        workIs(List.of(QUESTION_1, QUESTION_2));
        attempted(List.of());

        assertThat(service.isCompleted(EXERCISE_ID, STUDENT_ID)).isFalse();
    }

    @Test
    @DisplayName("Выполнен один вопрос, но остались другие элементы — работа не завершена")
    void partiallyAttempted_isNotCompleted() {
        workIs(List.of(QUESTION_1, QUESTION_2));
        attempted(List.of(QUESTION_1));

        assertThat(service.isCompleted(EXERCISE_ID, STUDENT_ID)).isFalse();
    }

    @Test
    @DisplayName("Выполнен последний элемент — работа завершена")
    void allAttempted_isCompleted() {
        workIs(List.of(QUESTION_1, QUESTION_2));
        attempted(List.of(QUESTION_1, QUESTION_2));

        assertThat(service.isCompleted(EXERCISE_ID, STUDENT_ID)).isTrue();
    }

    @Test
    @DisplayName("Ответ неверный или пустой — элемент всё равно считается выполненным")
    void wrongAnswer_stillCountsAsAttempted() {
        // Попытка записывается при каждой отправке — независимо от правильности.
        workIs(List.of(QUESTION_1));
        attempted(List.of(QUESTION_1));

        assertThat(service.isCompleted(EXERCISE_ID, STUDENT_ID)).isTrue();
    }

    @Test
    @DisplayName("Повторная отправка ответа не меняет состояние завершения")
    void repeatedAttempt_doesNotChangeCompletion() {
        workIs(List.of(QUESTION_1));
        attempted(List.of(QUESTION_1, QUESTION_1));

        assertThat(service.isCompleted(EXERCISE_ID, STUDENT_ID)).isTrue();
    }

    @Test
    @DisplayName("Работа без отвечаемых элементов никогда не считается завершённой (fail-closed)")
    void emptyWork_isNotCompleted() {
        workIs(List.of());

        assertThat(service.isCompleted(EXERCISE_ID, STUDENT_ID)).isFalse();
        verifyNoInteractions(attemptRepository);
    }

    @Test
    @DisplayName("Неизвестная работа или ученик — работа не завершена")
    void unknownIds_areNotCompleted() {
        assertThat(service.isCompleted(null, STUDENT_ID)).isFalse();
        assertThat(service.isCompleted(EXERCISE_ID, null)).isFalse();
        verifyNoInteractions(questionRepository, attemptRepository);
    }

    @Test
    @DisplayName("Попытка по вопросу вне работы не засчитывается")
    void attemptOutsideTheWork_isNotCounted() {
        workIs(List.of(QUESTION_1, QUESTION_2));
        // QUESTION_3 не входит в состав работы — он не влияет на завершение.
        attempted(List.of(QUESTION_1, QUESTION_3));

        assertThat(service.isCompleted(EXERCISE_ID, STUDENT_ID)).isFalse();
    }
}
