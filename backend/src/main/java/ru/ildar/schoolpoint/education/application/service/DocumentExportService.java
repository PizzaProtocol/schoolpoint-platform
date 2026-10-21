package ru.ildar.schoolpoint.education.application.service;

import com.fasterxml.jackson.databind.JsonNode;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.assessment.application.dto.QuestionResponse;
import ru.ildar.schoolpoint.assessment.application.service.QuestionBankService;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.context.SchoolContext;
import ru.ildar.schoolpoint.context.SchoolContextData;
import ru.ildar.schoolpoint.education.application.dto.export.ExportAudience;
import ru.ildar.schoolpoint.education.application.dto.export.ExportDocumentResponse;
import ru.ildar.schoolpoint.education.application.port.out.ExercisePersistencePort;
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.domain.model.LessonDocument;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class DocumentExportService {

    private final ExercisePersistencePort exerciseRepository;
    private final LessonDocumentPersistenceService lessonDocumentPersistenceService;
    private final QuestionBankService questionBankService;
    private final ExerciseExportService exerciseExportService;
    private final LessonExportService lessonExportService;
    private final SchoolContext schoolContext;
    private final LessonAccessGuard lessonAccessGuard;

    public ExportDocumentResponse getExerciseExportDocument(Long exerciseId, ExportAudience audience,
                                                            Long currentUserId,
                                                            List<UUID> questionIds) {
        Exercise exercise = findExerciseWithVisibility(exerciseId, currentUserId);

        List<QuestionResponse> questions = questionBankService
                .findAllByExerciseId(exerciseId);

        if (questionIds != null && !questionIds.isEmpty()) {
            validateQuestionIdsBelongToExercise(questions, questionIds, exerciseId);
            questions = questions.stream()
                    .filter(q -> questionIds.contains(q.id()))
                    .toList();
        }

        return exerciseExportService.toExportDocument(exercise, questions, audience);
    }

    private void validateQuestionIdsBelongToExercise(List<QuestionResponse> questions,
                                                      List<UUID> requestedIds,
                                                      Long exerciseId) {
        java.util.Set<UUID> exerciseQuestionIds = questions.stream()
                .map(QuestionResponse::id)
                .collect(java.util.stream.Collectors.toSet());

        for (UUID requestedId : requestedIds) {
            if (!exerciseQuestionIds.contains(requestedId)) {
                throw new BusinessException(
                        "Question " + requestedId + " does not belong to exercise " + exerciseId);
            }
        }
    }

    /**
     * Export lesson document with secure draft fallback and audience filtering.
     * <p>
     * <b>Document resolution order:</b>
     * <ol>
     *   <li>Published version — always accessible to any user with {@code LESSON_VIEW}.</li>
     *   <li>Draft version — accessible only if the user is the lesson owner ({@code createdBy}).</li>
     *   <li>Empty document — returned if no content exists at all.</li>
     * </ol>
     * <p>
     * <b>Audience filtering:</b> When {@code audience == STUDENT}, teacher-only content
     * (e.g. CALLOUT blocks used as teacher notes) is excluded from the output.
     *
     * @param lessonId      the lesson ID
     * @param topicId       the topic ID (structural scope boundary — same as canonical read)
     * @param audience      export audience (STUDENT or TEACHER)
     * @param currentUserId the authenticated user's ID
     */
    public ExportDocumentResponse getLessonExportDocument(Long lessonId, Long topicId,
                                                           ExportAudience audience,
                                                           Long currentUserId) {
        Lesson lesson = lessonAccessGuard.requireLessonReadable(lessonId, topicId, currentUserId);

        LessonDocument document = null;

        // Try to load published first
        if (lesson.getPublishedVersion() != null) {
            document = lessonDocumentPersistenceService
                .findPublished(lessonId, lesson.getPublishedVersion()).orElse(null);
        }

        // Fallback to draft ONLY if user is the owner
        if (document == null && lesson.getCreatedBy().equals(currentUserId)) {
            document = lessonDocumentPersistenceService.findActiveDraft(lessonId).orElse(null);
        }

        if (document == null) {
            return new ExportDocumentResponse.LessonDocument(lesson.getTitle(), List.of());
        }

        Map<UUID, QuestionResponse> referencedQuestions =
                resolveReferencedQuestions(document.getContent());

        return lessonExportService.toExportDocument(
                lesson.getTitle(), document.getContent(), audience, referencedQuestions);
    }

    /**
     * Resolves the questions referenced by the {@code QUESTION_REFERENCE} blocks
     * of the lesson.
     * <p>
     * The block stores only the reference ({@code data.questionId}), so the task
     * text has to come from the question bank. Only the referenced ids are
     * loaded — one query per distinct question. A missing question never breaks
     * the export: the block is exported as «Вопрос недоступен».
     */
    private Map<UUID, QuestionResponse> resolveReferencedQuestions(JsonNode content) {
        Map<UUID, QuestionResponse> resolved = new LinkedHashMap<>();
        if (content == null || !content.has("blocks") || !content.get("blocks").isArray()) {
            return resolved;
        }

        for (JsonNode block : content.get("blocks")) {
            if (!"QUESTION_REFERENCE".equals(block.path("type").asText(""))) {
                continue;
            }
            String rawId = block.path("data").path("questionId").asText("");
            if (rawId.isBlank()) {
                continue;
            }
            UUID questionId;
            try {
                questionId = UUID.fromString(rawId);
            } catch (IllegalArgumentException invalid) {
                log.warn("Lesson export: block references a malformed question id {}", rawId);
                continue;
            }
            if (resolved.containsKey(questionId)) {
                continue;
            }
            try {
                resolved.put(questionId, questionBankService.getQuestion(questionId));
            } catch (NotFoundException missing) {
                log.warn("Lesson export: referenced question {} does not exist", questionId);
            }
        }
        return resolved;
    }

    private Exercise findExerciseWithVisibility(Long exerciseId, Long currentUserId) {
        Long schoolId = schoolContext.getCurrent()
                .map(SchoolContextData::id)
                .orElse(null);

        return exerciseRepository.findByIdAndSchoolIdVisible(exerciseId, schoolId, currentUserId)
                .orElseThrow(() -> new NotFoundException("Exercise not found: " + exerciseId));
    }
}
