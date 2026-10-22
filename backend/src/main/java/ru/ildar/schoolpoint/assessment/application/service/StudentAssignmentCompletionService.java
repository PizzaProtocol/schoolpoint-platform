package ru.ildar.schoolpoint.assessment.application.service;

import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.assessment.domain.AssessmentQuestionRepository;
import ru.ildar.schoolpoint.assessment.domain.QuestionAttemptRepository;

/**
 * Completion state of the work assigned to a student ("назначенная работа").
 *
 * <p><b>What the assignment is.</b> In the student flow the only work container the
 * server can resolve from the request is the {@code Exercise} that owns the question:
 * {@code QuestionEntity.exercise} is a mandatory link for the student endpoints
 * ({@code QuestionAuthorizationService.resolveExercise} rejects a question without an
 * exercise), and the exercise is the task document of the assignment — the frontend
 * task editor loads exactly the questions of one exercise
 * ({@code useTaskDocument(exerciseId) → questionsApi.listByExercise}).
 *
 * <p><b>What the elements are.</b> The elements of the work are the questions of that
 * exercise the student is able to answer: not soft-deleted and published
 * ({@code AssessmentQuestionRepository.findWorkQuestionIdsByExerciseId}). Draft-only,
 * archived and deleted questions are not elements the student could ever complete.
 *
 * <p><b>How an element is completed.</b> An element is completed when the student has
 * an attempt on it ({@code question_attempt}). The attempt is written for every
 * submitted answer, regardless of correctness — an incorrect or empty answer still
 * means the element was worked on. Checking a single question is therefore NOT a
 * completion of the whole work.
 *
 * <p><b>How the work is completed.</b> The work is completed when every element of it
 * has an attempt. The state is derived from the existing execution records — no
 * separate "assignment status" is stored and no new status is introduced.
 *
 * <p>Fail-closed: a work without answerable elements is never reported as completed,
 * and an unknown exercise or student yields {@code false}.
 */
@Service
@RequiredArgsConstructor
public class StudentAssignmentCompletionService {

    private final AssessmentQuestionRepository questionRepository;
    private final QuestionAttemptRepository attemptRepository;

    /**
     * @param exerciseId the exercise that owns the work (never null)
     * @param studentId  the student the state is computed for (never null)
     * @return {@code true} when every answerable question of the exercise has an
     *         attempt of this student
     */
    @Transactional(readOnly = true)
    public boolean isCompleted(Long exerciseId, Long studentId) {
        if (exerciseId == null || studentId == null) {
            return false;
        }

        List<UUID> workQuestionIds = questionRepository.findWorkQuestionIdsByExerciseId(exerciseId);
        if (workQuestionIds.isEmpty()) {
            // Nothing the student could complete — stay fail-closed.
            return false;
        }

        Set<UUID> attempted = new HashSet<>(
                attemptRepository.findAttemptedQuestionIdsByStudentAndExercise(studentId, exerciseId));

        return attempted.containsAll(workQuestionIds);
    }
}
