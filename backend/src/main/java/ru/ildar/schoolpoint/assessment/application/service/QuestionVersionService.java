package ru.ildar.schoolpoint.assessment.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.assessment.application.dto.QuestionResponse;
import ru.ildar.schoolpoint.assessment.application.mapper.QuestionMapper;
import ru.ildar.schoolpoint.assessment.domain.AssessmentQuestionRepository;
import ru.ildar.schoolpoint.assessment.domain.QuestionEntity;
import ru.ildar.schoolpoint.assessment.domain.QuestionVersionEntity;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.common.auth.CurrentUserProvider;
import ru.ildar.schoolpoint.common.exception.NotFoundException;

import java.util.UUID;

@Service
@RequiredArgsConstructor
public class QuestionVersionService {

    private final AssessmentQuestionRepository questionRepository;
    private final QuestionMapper questionMapper;
    private final Audit audit;
    private final CurrentUserProvider currentUserProvider;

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
        QuestionVersionEntity version = question.publishVersion(versionId);
        audit.record()
            .updated(question)
            .by(currentUserId, null, null, null)
            .commit();
        return questionMapper.toResponse(question, version);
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
