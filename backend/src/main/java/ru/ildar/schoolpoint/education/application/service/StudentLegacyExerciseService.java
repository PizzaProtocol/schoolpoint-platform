package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.assessment.application.dto.StudentInputDefinition;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputContentElement;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputDefinition;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputQuestionContent;
import ru.ildar.schoolpoint.assessment.application.service.InputQuestionAnswerService;
import ru.ildar.schoolpoint.assessment.application.service.SimpleValueQuestionAnswerService;
import ru.ildar.schoolpoint.assessment.application.service.QuestionAuthorizationService;
import ru.ildar.schoolpoint.assessment.domain.AnswerFeedbackMode;
import ru.ildar.schoolpoint.assessment.domain.AssessmentQuestionRepository;
import ru.ildar.schoolpoint.assessment.domain.EvaluationMode;
import ru.ildar.schoolpoint.assessment.domain.QuestionEntity;
import ru.ildar.schoolpoint.assessment.domain.QuestionStatus;
import ru.ildar.schoolpoint.assessment.domain.QuestionType;
import ru.ildar.schoolpoint.assessment.domain.QuestionVersionEntity;
import ru.ildar.schoolpoint.assessment.domain.TaskEntity;
import ru.ildar.schoolpoint.assessment.domain.QuestionVersionRepository;
import ru.ildar.schoolpoint.assessment.domain.InputType;
import ru.ildar.schoolpoint.common.auth.CurrentUserProvider;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.application.dto.student.StudentLegacyActivityQuestionsResponse;
import ru.ildar.schoolpoint.education.application.dto.student.StudentLegacyQuestionResponse;
import ru.ildar.schoolpoint.education.domain.model.Activity;
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.education.domain.model.ExerciseStatus;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationActivityRepository;
import ru.ildar.schoolpoint.context.SchoolContext;
import ru.ildar.schoolpoint.context.SchoolContextData;
import ru.ildar.schoolpoint.education.application.port.out.ExercisePersistencePort;

import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;

/**
 * Student-facing read service for legacy Activities (without ExerciseReference).
 *
 * <p>Loads published questions from the live Exercise/Question tables and maps them
 * to student-safe DTOs. Only PUBLISHED question versions are served.
 *
 * <p>Authorization: requires the student to have access to the lesson containing
 * the activity. The question authorization service ensures the student can view
 * questions belonging to the exercise.
 *
 * <p>Security: correct answers are never exposed. The DTOs contain only the data
 * needed for rendering and submitting answers via the existing Legacy Submit API
 * ({@code GET /api/v1/questions/{questionId}/student} and
 * {@code POST /api/v1/questions/{questionVersionId}/answer}).
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class StudentLegacyExerciseService {

    private final EducationActivityRepository activityRepository;
    private final ExercisePersistencePort exerciseRepository;
    private final AssessmentQuestionRepository questionRepository;
    private final QuestionVersionRepository questionVersionRepository;
    private final QuestionAuthorizationService authorizationService;
    private final InputQuestionAnswerService inputQuestionAnswerService;
    private final SimpleValueQuestionAnswerService simpleValueQuestionAnswerService;
    private final CurrentUserProvider currentUserProvider;
    private final SchoolContext schoolContext;

    /**
     * Gets published questions for a legacy Activity (without ExerciseReference).
     *
     * @param activityId the Activity ID (must not have an ExerciseReference)
     * @param topicId    the Topic ID for authorization context
     * @param lessonId   the Lesson ID for authorization context
     * @return student-safe response with published questions
     */
    public StudentLegacyActivityQuestionsResponse getLegacyActivityQuestions(
            Long activityId, Long topicId, Long lessonId) {

        // Verify activity exists and belongs to the lesson
        Activity activity = activityRepository.findByIdAndLessonIdAndIsDeletedFalse(activityId, lessonId)
                .orElseThrow(() -> new NotFoundException("Activity not found: " + activityId));

        // Must be a legacy activity (no ExerciseReference)
        if (activity.getExerciseReferenceId() != null) {
            throw new BusinessException(
                    "Activity " + activityId + " has an ExerciseReference; use snapshot flow instead");
        }

        Long exerciseId = activity.getExerciseId();
        if (exerciseId == null) {
            // No exercise linked - return empty response
            return new StudentLegacyActivityQuestionsResponse(
                    activityId, null, null, List.of());
        }

        // Verify exercise exists and is published
        Exercise exercise = exerciseRepository.findByIdAndSchoolId(exerciseId, resolveSchoolId())
                .orElseThrow(() -> new NotFoundException("Exercise not found: " + exerciseId));

        if (exercise.getStatus() != ExerciseStatus.PUBLISHED) {
            throw new BusinessException("Exercise is not published: " + exerciseId);
        }

        // Check student has access to view questions in this exercise
        // through the specific activity-lesson chain (validates the exact chain)
        authorizationService.assertCanViewExercise(
                exerciseId, lessonId, activityId, currentUserProvider.getCurrentUserId());

        // Get published questions for this exercise
        List<QuestionEntity> questions = questionRepository.findByExerciseIdAndIsDeletedFalse(exerciseId);

        List<StudentLegacyQuestionResponse> studentQuestions = new ArrayList<>();
        for (QuestionEntity question : questions) {
            // Get the published version
            Optional<QuestionVersionEntity> publishedVersion = question.getPublishedVersion();
            if (publishedVersion.isEmpty()) {
                // Skip questions without a published version
                log.debug("Skipping question {} - no published version", question.getId());
                continue;
            }

            QuestionVersionEntity version = publishedVersion.get();

            // Build student-safe DTO based on question type
            StudentLegacyQuestionResponse dto = buildStudentQuestionResponse(version, question.getId());
            if (dto != null) {
                studentQuestions.add(dto);
            }
        }

        return new StudentLegacyActivityQuestionsResponse(
                activityId,
                exerciseId,
                exercise.getTitle(),
                studentQuestions
        );
    }

    /**
     * Builds a student-safe DTO from a published question version.
     * Delegates to the existing assessment services for proper content parsing.
     */
    private StudentLegacyQuestionResponse buildStudentQuestionResponse(
            QuestionVersionEntity version, UUID questionId) {

        QuestionType type = version.getQuestionType();

        try {
            if (type == QuestionType.INPUT
                    || type == QuestionType.FILL_GAPS
                    || type == QuestionType.FILL_IN_BLANKS) {
                return buildInputQuestionResponse(version, questionId, type);
            } else if (type == QuestionType.SHORT_TEXT
                    || type == QuestionType.NUMBER) {
                return buildSimpleValueQuestionResponse(version, questionId, type);
            } else if (type == QuestionType.EXPRESSION) {
                return buildExpressionQuestionResponse(version, questionId);
            } else if (type == QuestionType.SENTENCE_BUILDER) {
                return buildSentenceBuilderResponse(version, questionId);
            } else {
                // Unsupported type for legacy student flow
                log.warn("Unsupported question type for legacy student flow: {}", type);
                return null;
            }
        } catch (Exception e) {
            log.warn("Failed to build student response for question version {}: {}", version.getId(), e.getMessage());
            return null;
        }
    }

    private StudentLegacyQuestionResponse buildInputQuestionResponse(
            QuestionVersionEntity version, UUID questionId, QuestionType type) {

        // Parse structured content
        InputQuestionContent content = inputQuestionAnswerService.parseContentForStudent(version);

        // Get assignment completion status
        boolean assignmentCompleted = false; // Will be computed by the service if needed

        // Sanitized inputs without correct answers
        List<StudentInputDefinition> inputs = content.inputs().stream()
                .map(d -> new StudentInputDefinition(
                        d.id(), d.inputType(), d.effectiveEvaluationMode()))
                .toList();

        // Get explanation per feedback policy
        String explanation = getDisclosedExplanation(version);

        return new StudentLegacyQuestionResponse(
                version.getId(),
                questionId,
                version.getQuestionText(),
                type,
                version.getPoints(),
                content.content(),
                inputs,
                version.getAnswerFeedbackMode(),
                explanation
        );
    }

    private StudentLegacyQuestionResponse buildSimpleValueQuestionResponse(
            QuestionVersionEntity version, UUID questionId, QuestionType type) {

        // Use the existing service to get the student-safe view
        // We need to extract the primary task and build the response manually
        // to avoid calling the service which requires authorization context

        // For SHORT_TEXT/NUMBER, the question text comes from the primary task content
        // The correct answer is in the task options - we must NOT include it
        String questionText = extractPrimaryTaskContent(version);
        String explanation = getDisclosedExplanation(version);

        return new StudentLegacyQuestionResponse(
                version.getId(),
                questionId,
                questionText,
                type,
                version.getPoints(),
                List.of(), // no structured content for simple value types
                List.of(), // no input definitions
                version.getAnswerFeedbackMode(),
                explanation
        );
    }

    /**
     * Student-safe view for EXPRESSION. Only the single answer field definition is
     * exposed; the correct answer lives in the task options and is never read here.
     */
    private StudentLegacyQuestionResponse buildExpressionQuestionResponse(
            QuestionVersionEntity version, UUID questionId) {

        String questionText = extractPrimaryTaskContent(version);
        String explanation = getDisclosedExplanation(version);

        return new StudentLegacyQuestionResponse(
                version.getId(),
                questionId,
                questionText,
                QuestionType.EXPRESSION,
                version.getPoints(),
                List.of(new InputContentElement("INPUT", null, "answer", null)),
                List.of(new StudentInputDefinition(
                        "answer", InputType.TEXT, EvaluationMode.IMMEDIATE)),
                version.getAnswerFeedbackMode(),
                explanation
        );
    }

    private StudentLegacyQuestionResponse buildSentenceBuilderResponse(
            QuestionVersionEntity version, UUID questionId) {

        // Parse content for sentence builder
        InputQuestionContent content = inputQuestionAnswerService.parseContentForStudent(version);

        String explanation = getDisclosedExplanation(version);

        return new StudentLegacyQuestionResponse(
                version.getId(),
                questionId,
                version.getQuestionText(),
                QuestionType.SENTENCE_BUILDER,
                version.getPoints(),
                content.content(),
                content.inputs().stream()
                        .map(d -> new StudentInputDefinition(
                                d.id(), d.inputType(), d.effectiveEvaluationMode()))
                        .toList(),
                version.getAnswerFeedbackMode(),
                explanation
        );
    }

    private String extractPrimaryTaskContent(QuestionVersionEntity version) {
        return version.getTasks().stream()
                .filter(t -> t.getPosition() == 1)
                .findFirst()
                .map(TaskEntity::getContent)
                .orElse(version.getQuestionText());
    }

    private String getDisclosedExplanation(QuestionVersionEntity version) {
        // For student view, explanation is disclosed based on feedback mode
        // IMMEDIATE: always disclosed
        // CREATOR_ONLY: never disclosed to students
        // AFTER_COMPLETION: only disclosed after work completion (simplified: return null for now)
        AnswerFeedbackMode mode = version.getAnswerFeedbackMode();
        if (mode == AnswerFeedbackMode.IMMEDIATE) {
            // Get explanation from primary task for simple value types, or version for structured
            return extractExplanation(version);
        }
        return null;
    }

    private String extractExplanation(QuestionVersionEntity version) {
        // Try primary task first (for simple value types)
        String taskExplanation = version.getTasks().stream()
                .filter(t -> t.getPosition() == 1)
                .map(TaskEntity::getGeneralExplanation)
                .filter(Objects::nonNull)
                .findFirst()
                .orElse(null);

        if (taskExplanation != null) {
            return taskExplanation;
        }

        // Fall back to version-level explanation
        return version.getExplanation();
    }

    private Long resolveSchoolId() {
        return schoolContext.getCurrent()
                .map(SchoolContextData::id)
                .orElse(null);
    }
}
