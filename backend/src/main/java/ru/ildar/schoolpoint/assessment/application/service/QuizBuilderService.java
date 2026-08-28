package ru.ildar.schoolpoint.assessment.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.assessment.application.dto.*;
import ru.ildar.schoolpoint.assessment.domain.*;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.authorization.provider.CurrentUserProvider;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;

import java.util.UUID;

@Service
@RequiredArgsConstructor
public class QuizBuilderService {

    private final QuizRepository quizRepository;
    private final QuestionVersionRepository questionVersionRepository;
    private final CurrentUserProvider currentUserProvider;
    private final Audit audit;

    @Transactional
    public QuizResponse createQuiz(CreateQuizRequest request) {
        Long currentUserId = currentUserProvider.getCurrentUserId();
        QuizType quizType = parseQuizType(request.quizType());

        QuizEntity quiz = new QuizEntity(currentUserId);

        quiz.addNewVersion(
                request.title(), request.description(),
                quizType, QuizStatus.DRAFT,
                request.timeLimitMinutes(), request.attemptLimit(),
                request.randomOrder(), request.shuffleAnswers(),
                request.passingScorePercent(),
                currentUserId);

        QuizEntity saved = quizRepository.save(quiz);
        QuizVersionEntity currentVersion = saved.getCurrentVersion()
                .orElseThrow(() -> new IllegalStateException(
                        "Quiz invariant violated: no current version after addNewVersion(). "
                                + "This indicates a programming error."));

        audit.record()
            .created(saved)
            .by(currentUserId, null, null, null)
            .commit();

        return toResponse(saved, currentVersion);
    }

    @Transactional(readOnly = true)
    public QuizResponse getQuiz(UUID id) {
        QuizEntity quiz = requireQuiz(id);
        QuizVersionEntity currentVersion = quiz.getCurrentVersion()
                .orElseThrow(() -> new NotFoundException("Quiz has no versions"));
        return toResponse(quiz, currentVersion);
    }

    @Transactional(readOnly = true)
    public Page<QuizListItemResponse> listQuizzes(QuizStatus status, String search, Pageable pageable) {
        return quizRepository.findQuizzesForListing(status, search, pageable)
                .map(quiz -> {
                    QuizVersionEntity v = quiz.getCurrentVersion()
                            .orElseThrow(() -> new IllegalStateException(
                                    "Quiz invariant violated: " + quiz.getId()
                                            + " has no current version"));
                    return new QuizListItemResponse(
                            quiz.getId(), quiz.getCreatedBy(),
                            quiz.getCreatedAt(), quiz.getUpdatedAt(),
                            v.getTitle(), v.getQuizType().name(),
                            v.getStatus().name(), v.getQuestions().size());
                });
    }

    @Transactional
    public void deleteQuiz(UUID id) {
        QuizEntity quiz = requireQuiz(id);
        quiz.assertOwner(currentUserProvider.getCurrentUserId());
        Long currentUserId = currentUserProvider.getCurrentUserId();
        quizRepository.delete(quiz);

        audit.record()
            .deleted(quiz)
            .by(currentUserId, null, null, null)
            .commit();
    }

    @Transactional
    public QuizResponse addVersion(UUID quizId, CreateQuizRequest request) {
        Long currentUserId = currentUserProvider.getCurrentUserId();
        QuizEntity quiz = requireQuiz(quizId);
        quiz.assertOwner(currentUserId);

        QuizType quizType = parseQuizType(request.quizType());

        QuizVersionEntity version = quiz.addNewVersion(
                request.title(), request.description(),
                quizType, QuizStatus.DRAFT,
                request.timeLimitMinutes(), request.attemptLimit(),
                request.randomOrder(), request.shuffleAnswers(),
                request.passingScorePercent(),
                currentUserId);

        QuizEntity saved = quizRepository.save(quiz);
        return toResponse(saved, version);
    }

    @Transactional
    public QuizQuestionResponse addQuestion(UUID quizId, int versionNumber, AddQuestionRequest request) {
        QuizEntity quiz = requireQuiz(quizId);
        quiz.assertOwner(currentUserProvider.getCurrentUserId());

        QuestionVersionEntity questionVersion = questionVersionRepository
                .findById(request.questionVersionId())
                .orElseThrow(() -> new NotFoundException("Question version not found"));

        if (questionVersion.getStatus() != QuestionStatus.PUBLISHED) {
            throw new BusinessException(
                    "Cannot add question: question version status is " + questionVersion.getStatus()
                            + ", expected PUBLISHED");
        }

        QuizQuestionEntity question = quiz.addQuestion(
                versionNumber, request.questionVersionId(), request.orderNumber(),
                request.customPoints(), request.xpReward(), request.required());

        quizRepository.save(quiz);

        return new QuizQuestionResponse(
                question.getId(), question.getQuestionVersionId(),
                question.getOrderNumber(), question.getCustomPoints(),
                question.getXpReward(), question.isRequired());
    }

    @Transactional
    public void removeQuestion(UUID quizId, int versionNumber, UUID questionVersionId) {
        QuizEntity quiz = requireQuiz(quizId);
        quiz.assertOwner(currentUserProvider.getCurrentUserId());

        quiz.removeQuestion(versionNumber, questionVersionId);
        quizRepository.save(quiz);
    }

    @Transactional
    public void submitForReview(UUID quizId, int versionNumber) {
        QuizEntity quiz = requireQuiz(quizId);
        quiz.assertOwner(currentUserProvider.getCurrentUserId());

        quiz.submitVersionForReview(versionNumber);
        quizRepository.save(quiz);
    }

    @Transactional
    public void publishVersion(UUID quizId, int versionNumber) {
        QuizEntity quiz = requireQuiz(quizId);
        Long currentUserId = currentUserProvider.getCurrentUserId();

        quiz.publishVersion(versionNumber, currentUserId);
        quizRepository.save(quiz);

        audit.record()
            .updated(quiz)
            .by(currentUserId, null, null, null)
            .commit();
    }

    @Transactional
    public void archiveVersion(UUID quizId, int versionNumber) {
        QuizEntity quiz = requireQuiz(quizId);

        quiz.archiveVersion(versionNumber);
        quizRepository.save(quiz);
    }

    private QuizEntity requireQuiz(UUID id) {
        return quizRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Quiz not found"));
    }

    private QuizType parseQuizType(String value) {
        try {
            return QuizType.valueOf(value);
        } catch (IllegalArgumentException | NullPointerException e) {
            throw new BusinessException("Invalid quiz type: " + value);
        }
    }

    private QuizResponse toResponse(QuizEntity quiz, QuizVersionEntity version) {
        return new QuizResponse(
                quiz.getId(), quiz.getCreatedBy(),
                quiz.getCreatedAt(), quiz.getUpdatedAt(),
                toVersionResponse(version));
    }

    private QuizVersionResponse toVersionResponse(QuizVersionEntity v) {
        return new QuizVersionResponse(
                v.getId(), v.getVersionNumber(), v.getTitle(), v.getDescription(),
                v.getQuizType().name(), v.getStatus().name(),
                v.getTimeLimitMinutes(), v.getAttemptLimit(),
                v.isRandomOrder(), v.isShuffleAnswers(),
                v.getPassingScorePercent(),
                v.getQuestions().stream()
                        .map(q -> new QuizQuestionResponse(
                                q.getId(), q.getQuestionVersionId(),
                                q.getOrderNumber(), q.getCustomPoints(),
                                q.getXpReward(), q.isRequired()))
                        .toList(),
                v.getCreatedAt());
    }
}
