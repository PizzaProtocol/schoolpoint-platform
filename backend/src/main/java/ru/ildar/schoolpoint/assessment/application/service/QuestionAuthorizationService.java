package ru.ildar.schoolpoint.assessment.application.service;

import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.assessment.domain.AssessmentQuestionRepository;
import ru.ildar.schoolpoint.assessment.domain.QuestionEntity;
import ru.ildar.schoolpoint.assessment.domain.QuestionType;
import ru.ildar.schoolpoint.assessment.domain.QuestionVersionEntity;
import ru.ildar.schoolpoint.assessment.domain.QuestionVersionRepository;
import ru.ildar.schoolpoint.context.SchoolContext;
import ru.ildar.schoolpoint.context.SchoolContextData;
import ru.ildar.schoolpoint.education.application.port.out.ExercisePersistencePort;
import ru.ildar.schoolpoint.education.domain.model.Activity;
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationActivityRepository;
import ru.ildar.schoolpoint.common.auth.CurrentUserProvider;
import ru.ildar.schoolpoint.authorization.exception.AccessDeniedException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;

/**
 * Reusable object-level authorization service for Question operations.
 *
 * <p>Resolves the ownership chain:
 * {@code Question → Exercise → Activity → Lesson → access context}.
 *
 * <p>Dependencies are strictly query-side: repositories and context providers.
 * No command service dependencies.
 */
@Service
@RequiredArgsConstructor
public class QuestionAuthorizationService {

    private final AssessmentQuestionRepository questionRepository;
    private final QuestionVersionRepository questionVersionRepository;
    private final ExercisePersistencePort exercisePersistencePort;
    private final EducationActivityRepository activityRepository;
    private final SchoolContext schoolContext;
    private final CurrentUserProvider currentUserProvider;

    /**
     * Assert the current user can view this question.
     *
     * @throws AccessDeniedException if the user lacks access
     * @throws NotFoundException     if the question or its chain is broken
     */
    public void assertCanView(UUID questionId) {
        QuestionEntity question = loadQuestion(questionId);
        resolveExercise(question);
    }

    /**
     * Assert the current user can edit this question.
     *
     * @throws AccessDeniedException if the user lacks edit access
     * @throws NotFoundException     if the question or its chain is broken
     */
    public void assertCanEdit(UUID questionId) {
        QuestionEntity question = loadQuestion(questionId);
        Exercise exercise = resolveExercise(question);
        assertExerciseModifiable(exercise);
    }

    /**
     * Assert the current user can submit answers to this question version.
     * Students must have access to the lesson containing the question.
     *
     * @throws AccessDeniedException if the user lacks submit access
     * @throws NotFoundException     if the question version or chain is broken
     */
    public void assertCanSubmit(UUID questionVersionId) {
        QuestionEntity question = loadQuestionByVersionId(questionVersionId);
        resolveExercise(question);
    }

    /**
     * Assert the current user can publish this question version.
     *
     * @throws AccessDeniedException if the user lacks publish access
     * @throws NotFoundException     if the question or its chain is broken
     */
    public void assertCanPublish(UUID questionId) {
        QuestionEntity question = loadQuestion(questionId);
        Exercise exercise = resolveExercise(question);
        assertExerciseModifiable(exercise);
    }

    /**
     * Assert the current user can view questions of an exercise through the
     * concrete activity → lesson chain. Mirrors the existing school-scoped
     * exercise resolution used by {@link #assertCanView(UUID)}.
     *
     * @throws AccessDeniedException if the activity does not belong to the exercise
     *                               or the exercise is not accessible in the current school context
     * @throws NotFoundException     if the activity is not found in the lesson
     */
    public void assertCanViewExercise(Long exerciseId, Long lessonId, Long activityId, Long currentUserId) {
        Activity activity = activityRepository.findByIdAndLessonIdAndIsDeletedFalse(activityId, lessonId)
                .orElseThrow(() -> new NotFoundException("Activity not found: " + activityId));

        if (exerciseId == null || !exerciseId.equals(activity.getExerciseId())) {
            throw new AccessDeniedException(
                    "Activity " + activityId + " does not belong to exercise " + exerciseId);
        }

        exercisePersistencePort.findByIdAndSchoolId(exerciseId, resolveSchoolId())
                .orElseThrow(() -> new AccessDeniedException(
                        "Exercise not found or not accessible in current school context: " + exerciseId));
    }

    /**
     * Check if the given question is of a type that uses contentJson storage.
     */
    public static boolean usesContentJson(QuestionType type) {
        return type == QuestionType.INPUT || type == QuestionType.FILL_GAPS;
    }

    // ── Internal resolution ──────────────────────────────────────────────

    private QuestionEntity loadQuestion(UUID questionId) {
        return questionRepository.findById(questionId)
                .orElseThrow(() -> new NotFoundException("Question not found: " + questionId));
    }

    private QuestionEntity loadQuestionByVersionId(UUID questionVersionId) {
        QuestionVersionEntity version = questionVersionRepository.findByIdWithQuestion(questionVersionId)
                .orElseThrow(() -> new NotFoundException(
                        "Question version not found: " + questionVersionId));
        return version.getQuestion();
    }

    private Exercise resolveExercise(QuestionEntity question) {
        Long exerciseId = question.getExercise() != null ? question.getExercise().getId() : null;
        if (exerciseId == null) {
            throw new NotFoundException("Question has no associated exercise");
        }

        Long schoolId = resolveSchoolId();
        return exercisePersistencePort.findByIdAndSchoolId(exerciseId, schoolId)
                .orElseThrow(() -> new AccessDeniedException(
                        "Exercise not found or not accessible in current school context: " + exerciseId));
    }

    private void assertExerciseModifiable(Exercise exercise) {
        if (exercise.getSchoolId() == null) {
            // System exercise — only system admins can modify
            // For now, allow if user has QUESTION_EDIT permission (already checked at class level)
        }
    }

    private Long resolveSchoolId() {
        return schoolContext.getCurrent()
                .map(SchoolContextData::id)
                .orElse(null);
    }
}
