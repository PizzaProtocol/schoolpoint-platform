package ru.ildar.schoolpoint.assessment.application.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.assessment.application.dto.sentence.SentenceBuilderAnswer;
import ru.ildar.schoolpoint.assessment.application.dto.sentence.SentenceBuilderAnswerResult;
import ru.ildar.schoolpoint.assessment.application.dto.sentence.SentenceBuilderContent;
import ru.ildar.schoolpoint.assessment.application.dto.sentence.SentenceToken;
import ru.ildar.schoolpoint.assessment.application.dto.sentence.StudentSentenceBuilderQuestionResponse;
import ru.ildar.schoolpoint.assessment.domain.AssessmentQuestionRepository;
import ru.ildar.schoolpoint.assessment.domain.QuestionAttemptEntity;
import ru.ildar.schoolpoint.assessment.domain.QuestionAttemptRepository;
import ru.ildar.schoolpoint.assessment.domain.QuestionEntity;
import ru.ildar.schoolpoint.assessment.domain.QuestionStatus;
import ru.ildar.schoolpoint.assessment.domain.QuestionType;
import ru.ildar.schoolpoint.assessment.domain.QuestionVersionEntity;
import ru.ildar.schoolpoint.assessment.domain.QuestionVersionRepository;
import ru.ildar.schoolpoint.common.auth.CurrentUserProvider;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.ConflictException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;

@Service
@RequiredArgsConstructor
public class SentenceBuilderQuestionService {

    private static final org.slf4j.Logger log = org.slf4j.LoggerFactory.getLogger(SentenceBuilderQuestionService.class);

    private final AssessmentQuestionRepository questionRepository;
    private final QuestionVersionRepository questionVersionRepository;
    private final QuestionAttemptRepository attemptRepository;
    private final ObjectMapper objectMapper;
    private final CurrentUserProvider currentUserProvider;
    private final QuestionAuthorizationService authorizationService;
    private final SentenceTokenShuffler shuffler;
    private final SentenceBuilderAnswerEvaluator evaluator;

    @Transactional(readOnly = true)
    public StudentSentenceBuilderQuestionResponse getStudentQuestion(UUID questionId) {
        QuestionEntity question = questionRepository.findById(questionId)
                .orElseThrow(() -> new NotFoundException("Question not found"));
        if (question.isDeleted()) {
            throw new NotFoundException("Question not found");
        }
        QuestionVersionEntity published = question.getPublishedVersion()
                .orElseThrow(() -> new NotFoundException("Question has no published version"));
        if (published.getQuestionType() != QuestionType.SENTENCE_BUILDER) {
            throw new BusinessException("Only SENTENCE_BUILDER questions can be viewed through this endpoint");
        }
        authorizationService.assertCanView(questionId);
        SentenceBuilderContent content = parseContent(published);
        List<SentenceToken> shuffled = resolveStudentTokens(content);
        return new StudentSentenceBuilderQuestionResponse(
                published.getId(),
                published.getQuestionText(),
                shuffled,
                published.getPoints(),
                published.getAnswerFeedbackMode()
        );
    }

    /**
     * The authored presentation order wins when it is a valid permutation. Legacy
     * questions (no field) and malformed stored data keep the historical random
     * shuffle; a one-token payload is returned as-is instead of failing.
     */
    private List<SentenceToken> resolveStudentTokens(SentenceBuilderContent content) {
        List<SentenceToken> ordered = SentencePresentationOrder.apply(
                content.tokens(), content.presentationOrder());
        if (ordered != null) {
            return ordered;
        }
        if (content.tokens().size() < 2) {
            return List.copyOf(content.tokens());
        }
        return shuffler.shuffleDifferentFromCanonical(content.tokens());
    }

    @Transactional
    public SentenceBuilderAnswerResult submitAnswer(UUID questionVersionId, SentenceBuilderAnswer request) {
        Long studentId = currentUserProvider.getCurrentUserId();
        QuestionVersionEntity version = questionVersionRepository
                .findByIdWithQuestion(questionVersionId)
                .orElseThrow(() -> new NotFoundException("Question version not found"));
        if (version.getStatus() != QuestionStatus.PUBLISHED) {
            throw new ConflictException("Only PUBLISHED question versions can be answered, but status is " + version.getStatus(), "VERSION_NOT_PUBLISHED");
        }
        if (version.getQuestionType() != QuestionType.SENTENCE_BUILDER) {
            throw new BusinessException("Only SENTENCE_BUILDER questions can be answered through this endpoint");
        }
        QuestionEntity question = version.getQuestion();
        if (question.isDeleted()) {
            throw new NotFoundException("Question not found");
        }
        authorizationService.assertCanSubmit(version.getId());
        SentenceBuilderContent content = parseContent(version);
        boolean correct = evaluator.isCorrect(content, request.tokenIds());
        int earnedPoints = correct ? version.getPoints() : 0;

        QuestionAttemptEntity attempt = new QuestionAttemptEntity(
                studentId,
                version.getId(),
                writeJson(request.tokenIds()),
                version.getContentJson(),
                correct,
                earnedPoints
        );
        attemptRepository.save(attempt);

        log.debug("Student {} answered SENTENCE_BUILDER version {} correct={} points={}", studentId, version.getId(), correct, earnedPoints);

        return new SentenceBuilderAnswerResult(version.getId(), correct, earnedPoints, version.getPoints());
    }

    private SentenceBuilderContent parseContent(QuestionVersionEntity version) {
        if (version.getContentJson() == null || version.getContentJson().isBlank()) {
            throw new BusinessException("SENTENCE_BUILDER question version has no content_json: " + version.getId());
        }
        try {
            return objectMapper.readValue(version.getContentJson(), SentenceBuilderContent.class);
        } catch (JsonProcessingException e) {
            throw new BusinessException("Cannot parse content_json of question version " + version.getId(), e);
        }
    }

    private String writeJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Cannot serialize answer payload", e);
        }
    }
}
