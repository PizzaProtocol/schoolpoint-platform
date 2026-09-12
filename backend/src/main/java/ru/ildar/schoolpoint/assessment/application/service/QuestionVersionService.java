package ru.ildar.schoolpoint.assessment.application.service;

import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.assessment.application.dto.QuestionResponse;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputQuestionContent;
import ru.ildar.schoolpoint.assessment.application.mapper.InputContentJsonMapper;
import ru.ildar.schoolpoint.assessment.application.mapper.QuestionMapper;
import ru.ildar.schoolpoint.assessment.application.validation.FillGapsDocumentValidator;
import ru.ildar.schoolpoint.assessment.application.validation.InputContentValidator;
import ru.ildar.schoolpoint.assessment.domain.AssessmentQuestionRepository;
import ru.ildar.schoolpoint.assessment.domain.QuestionEntity;
import ru.ildar.schoolpoint.assessment.domain.QuestionType;
import ru.ildar.schoolpoint.assessment.domain.QuestionVersionEntity;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.common.auth.CurrentUserProvider;
import ru.ildar.schoolpoint.common.exception.NotFoundException;

import java.util.UUID;

@Service
@RequiredArgsConstructor
public class QuestionVersionService {

    private static final Logger log = LoggerFactory.getLogger(QuestionVersionService.class);

    private final AssessmentQuestionRepository questionRepository;
    private final QuestionMapper questionMapper;
    private final Audit audit;
    private final CurrentUserProvider currentUserProvider;
    private final InputContentJsonMapper inputContentJsonMapper;
    private final InputContentValidator inputContentValidator;
    private final FillGapsDocumentValidator fillGapsDocumentValidator;

    @Transactional
    public QuestionResponse createNewVersion(UUID questionId) {
        QuestionEntity question = findQuestion(questionId);
        QuestionVersionEntity newVersion = question.createDraftFromCurrent();
        return questionMapper.toResponse(question, newVersion);
    }

    @Transactional
    public QuestionResponse publishVersion(UUID questionId, UUID versionId) {
        Long currentUserId = currentUserProvider.getCurrentUserId();
        QuestionEntity question = findQuestion(questionId);
        QuestionVersionEntity version = question.getVersionById(versionId);

        if (version.getQuestionType() == QuestionType.INPUT) {
            log.debug("Validating structured question content before publish: type={}, versionId={}",
                    version.getQuestionType(), versionId);
            InputQuestionContent content = inputContentJsonMapper.mapContent(version.getContentJson());
            inputContentValidator.validate(content, false);
        } else if (version.getQuestionType() == QuestionType.FILL_GAPS) {
            log.debug("Validating structured question content before publish: type={}, versionId={}",
                    version.getQuestionType(), versionId);
            InputQuestionContent content = inputContentJsonMapper.mapContent(version.getContentJson());
            fillGapsDocumentValidator.validate(content, false);
        }

        QuestionVersionEntity published = question.publishVersion(versionId);
        audit.record()
            .updated(question)
            .by(currentUserId, null, null, null)
            .commit();
        return questionMapper.toResponse(question, published);
    }

    @Transactional
    public QuestionResponse archiveVersion(UUID questionId, UUID versionId) {
        QuestionEntity question = findQuestion(questionId);
        QuestionVersionEntity version = question.archiveVersion(versionId);
        return questionMapper.toResponse(question, version);
    }

    private QuestionEntity findQuestion(UUID id) {
        return questionRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Question not found"));
    }
}
