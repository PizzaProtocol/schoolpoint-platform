package ru.ildar.schoolpoint.assessment.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.assessment.application.dto.QuestionResponse;
import ru.ildar.schoolpoint.assessment.application.dto.QuestionSearchFilter;
import ru.ildar.schoolpoint.assessment.application.dto.QuestionVersionResponse;
import ru.ildar.schoolpoint.assessment.application.mapper.QuestionMapper;
import ru.ildar.schoolpoint.assessment.domain.AssessmentQuestionRepository;
import ru.ildar.schoolpoint.assessment.domain.QuestionEntity;
import ru.ildar.schoolpoint.assessment.domain.QuestionVersionEntity;
import ru.ildar.schoolpoint.assessment.infrastructure.persistence.QuestionSpecifications;
import ru.ildar.schoolpoint.common.exception.NotFoundException;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class QuestionQueryService {

    private final AssessmentQuestionRepository questionRepository;
    private final QuestionMapper questionMapper;

    @Transactional(readOnly = true)
    public QuestionResponse getQuestion(UUID id) {
        QuestionEntity question = findQuestion(id);
        QuestionVersionEntity currentVersion = question.getCurrentVersion()
                .orElseThrow(() -> new NotFoundException("Question has no versions"));
        return questionMapper.toResponse(question, currentVersion);
    }

    @Transactional(readOnly = true)
    public QuestionResponse getQuestionVersion(UUID id, int versionNumber) {
        QuestionEntity question = findQuestion(id);
        QuestionVersionEntity version = question.getVersions().stream()
                .filter(v -> v.getVersionNumber() == versionNumber)
                .findFirst()
                .orElseThrow(() -> new NotFoundException("Version not found"));
        return questionMapper.toResponse(question, version);
    }

    @Transactional(readOnly = true)
    public QuestionResponse getQuestionVersionById(UUID questionId, UUID versionId) {
        QuestionEntity question = findQuestion(questionId);
        return questionMapper.toResponse(question, question.getVersionById(versionId));
    }

    @Transactional(readOnly = true)
    public List<QuestionVersionResponse> getVersionHistory(UUID id) {
        QuestionEntity question = findQuestion(id);
        return questionMapper.toVersionResponseList(new ArrayList<>(question.getVersions()));
    }

    @Transactional(readOnly = true)
    public Page<QuestionResponse> searchQuestions(QuestionSearchFilter filter, Pageable pageable) {
        var spec = QuestionSpecifications.withFilter(filter);
        return questionRepository.findAll(spec, pageable)
                .map(q -> {
                    QuestionVersionEntity v = q.getCurrentVersion()
                            .orElseThrow(() -> new IllegalStateException(
                                    "Question " + q.getId() + " has no versions"));
                    return questionMapper.toResponse(q, v);
                });
    }

    @Transactional(readOnly = true)
    public Page<QuestionResponse> findByExerciseId(Long exerciseId, Pageable pageable) {
        List<QuestionResponse> responses = findAllByExerciseId(exerciseId);
        return new org.springframework.data.domain.PageImpl<>(responses, pageable, responses.size());
    }

    @Transactional(readOnly = true)
    public List<QuestionResponse> findAllByExerciseId(Long exerciseId) {
        List<QuestionEntity> questions = questionRepository.findByExerciseIdAndIsDeletedFalse(exerciseId);
        return questions.stream()
                .map(q -> {
                    QuestionVersionEntity v = q.getCurrentVersion()
                            .orElseThrow(() -> new IllegalStateException(
                                    "Question " + q.getId() + " has no versions"));
                    return questionMapper.toResponse(q, v);
                })
                .toList();
    }

    private QuestionEntity findQuestion(UUID id) {
        return questionRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Question not found"));
    }
}
