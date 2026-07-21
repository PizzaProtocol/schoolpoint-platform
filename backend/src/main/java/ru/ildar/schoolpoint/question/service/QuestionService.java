package ru.ildar.schoolpoint.question.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.time.TimeProvider;
import ru.ildar.schoolpoint.question.dto.StudentQuestionResponse;
import ru.ildar.schoolpoint.question.dto.StudentProgressResponse;
import ru.ildar.schoolpoint.question.dto.SubmitAnswerRequest;
import ru.ildar.schoolpoint.question.dto.SubmitAnswerResponse;
import ru.ildar.schoolpoint.question.entity.QuestionEntity;
import ru.ildar.schoolpoint.question.enums.QuestionFlowType;
import ru.ildar.schoolpoint.question.event.QuestionEventPublisher;
import ru.ildar.schoolpoint.question.flow.LearningQuestionFlowProcessor;
import ru.ildar.schoolpoint.question.flow.QuestionFlowResult;
import ru.ildar.schoolpoint.question.repository.LearningQuestionQueryRepository;
import ru.ildar.schoolpoint.question.repository.QuestionRepository;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.gamification.service.GamificationStatsService;
import ru.ildar.schoolpoint.profile.entity.StudentProfileEntity;
import ru.ildar.schoolpoint.user.repository.StudentProfileRepository;

import java.time.Instant;
import java.time.LocalDateTime;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;

import ru.ildar.schoolpoint.audit.annotation.AuditExempt;

@AuditExempt(reason = "Learning activity — covered by domain events")
@Slf4j
@Service
@RequiredArgsConstructor
public class QuestionService {

    private final QuestionRepository questionRepository;
    private final LearningQuestionQueryRepository learningQuestionQueryRepository;
    private final StudentProfileRepository studentProfileRepository;
    private final QuestionRateLimitService questionRateLimitService;
    private final ExactQuestionAnswerChecker exactQuestionAnswerChecker;
    private final LearningQuestionFlowProcessor learningQuestionFlowProcessor;
    private final QuestionEventPublisher questionEventPublisher;
    private final GamificationStatsService gamificationStatsService;
    private final TimeProvider timeProvider;

    @Transactional(readOnly = true)
    public StudentQuestionResponse getRandomQuestion(CurrentUser currentUser) {
        StudentProfileEntity studentProfile = studentProfileRepository.findByUser_Id(currentUser.userId())
                .orElseThrow(() -> new BusinessException("Student profile not found"));

        long count = learningQuestionQueryRepository.countUnsolvedLearningQuestions(studentProfile.getId());
        
        if (count == 0) {
            throw new BusinessException("No unanswered learning questions available");
        }

        int randomOffset = ThreadLocalRandom.current().nextInt((int) count);
        QuestionEntity question = learningQuestionQueryRepository.findRandomUnsolvedLearningQuestion(studentProfile.getId(), randomOffset)
                .orElseThrow(() -> new BusinessException("No unanswered learning questions available"));

        return new StudentQuestionResponse(
                question.getId(),
                question.getQuestion(),
                question.getPoints(),
                question.getFlowType(),
                question.getSubject().getId(),
                question.getSubject().getName()
        );
    }

    @Transactional
    public SubmitAnswerResponse submitAnswer(CurrentUser currentUser, SubmitAnswerRequest request) {
        questionRateLimitService.validateAnswerRateLimit(currentUser.userId());

        Instant now = timeProvider.now();
        UUID interactionId = UUID.randomUUID();
        UUID questionEventId = UUID.randomUUID();
        UUID xpEventId = UUID.randomUUID();

        StudentProfileEntity studentProfile = loadStudentProfile(currentUser.userId());
        QuestionEntity question = loadAndValidateLearningQuestion(request.questionId());

        QuestionFlowResult flowResult = learningQuestionFlowProcessor.processAnswer(
                studentProfile,
                question,
                request.answer(),
                now,
                interactionId
        );

        publishEvents(questionEventId, xpEventId, studentProfile, question, flowResult, now, interactionId);

        return new SubmitAnswerResponse(
                flowResult.correct(),
                flowResult.earnedXp(),
                studentProfile.getTotalXp(),
                question.getCorrectAnswer()
        );
    }

    private StudentProfileEntity loadStudentProfile(Long userId) {
        return studentProfileRepository.findByUserIdForUpdate(userId)
                .orElseThrow(() -> new BusinessException("Student profile not found"));
    }

    private QuestionEntity loadAndValidateLearningQuestion(Long questionId) {
        QuestionEntity question = questionRepository.findByIdAndActiveTrue(questionId)
                .orElseThrow(() -> new BusinessException("Question not found or inactive"));

        if (question.getFlowType() != QuestionFlowType.LEARNING) {
            throw new BusinessException("Only learning questions are allowed in this endpoint");
        }

        return question;
    }

    private void publishEvents(UUID questionEventId, UUID xpEventId, StudentProfileEntity studentProfile, QuestionEntity question,
                             QuestionFlowResult flowResult, Instant timestamp, UUID interactionId) {
        if (flowResult.progressionResult().isPresent()) {
            var progressionResult = flowResult.progressionResult().get();
            questionEventPublisher.publishLearningAnswerEvents(
                    questionEventId,
                    xpEventId,
                    studentProfile.getId(),
                    question.getId(),
                    flowResult.correct(),
                    flowResult.earnedXp(),
                    progressionResult.previousXp(),
                    progressionResult.newXp(),
                    timestamp,
                    interactionId
            );
        } else {
            questionEventPublisher.publishQuestionSolvedEvent(
                    questionEventId,
                    studentProfile.getId(),
                    question.getId(),
                    flowResult.correct(),
                    flowResult.earnedXp(),
                    timestamp,
                    interactionId
            );
        }
    }

    @Transactional(readOnly = true)
    public StudentProgressResponse getStudentProgress(CurrentUser currentUser) {
        StudentProfileEntity studentProfile = studentProfileRepository.findByUser_Id(currentUser.userId())
                .orElseThrow(() -> new BusinessException("Student profile not found"));

        var context = gamificationStatsService.buildContext(studentProfile);
        long totalActiveLearningQuestions = questionRepository.countByActiveTrueAndFlowType(QuestionFlowType.LEARNING);
        long unsolvedQuestions = totalActiveLearningQuestions - context.solvedQuestionsCount();

        return new StudentProgressResponse(
                studentProfile.getId(),
                context.totalXp(),
                context.level(),
                context.correctAnswersCount() + context.wrongAnswersCount(),
                context.correctAnswersCount(),
                context.wrongAnswersCount(),
                context.solvedQuestionsCount(),
                unsolvedQuestions
        );
    }
}
