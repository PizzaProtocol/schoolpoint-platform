package ru.ildar.schoolpoint.question.flow;

import lombok.extern.slf4j.Slf4j;
import ru.ildar.schoolpoint.progression.domain.ProgressionResult;
import ru.ildar.schoolpoint.question.entity.QuestionEntity;
import ru.ildar.schoolpoint.question.service.ExactQuestionAnswerChecker;
import ru.ildar.schoolpoint.question.service.QuestionAttemptRecorder;
import ru.ildar.schoolpoint.question.strategy.QuestionProgressionStrategy;
import ru.ildar.schoolpoint.profile.entity.StudentProfileEntity;

import java.time.Instant;
import java.util.UUID;

@Slf4j
public abstract class AbstractQuestionFlowProcessor {

    protected final ExactQuestionAnswerChecker exactQuestionAnswerChecker;
    protected final QuestionAttemptRecorder questionAttemptRecorder;
    protected final QuestionProgressionStrategy progressionStrategy;

    protected AbstractQuestionFlowProcessor(
            ExactQuestionAnswerChecker exactQuestionAnswerChecker,
            QuestionAttemptRecorder questionAttemptRecorder,
            QuestionProgressionStrategy progressionStrategy
    ) {
        this.exactQuestionAnswerChecker = exactQuestionAnswerChecker;
        this.questionAttemptRecorder = questionAttemptRecorder;
        this.progressionStrategy = progressionStrategy;
    }

    public QuestionFlowResult processAnswer(
            StudentProfileEntity studentProfile,
            QuestionEntity question,
            String userAnswer,
            Instant timestamp,
            UUID interactionId
    ) {
        boolean isCorrect = exactQuestionAnswerChecker.matches(question.getCorrectAnswer(), userAnswer);

        if (!isCorrect) {
            log.info("[Trace: {}] Student {} answered incorrectly for question {}",
                    interactionId, studentProfile.getId(), question.getId());
            recordAttempt(studentProfile, question, userAnswer, false, 0, timestamp, interactionId);
            return QuestionFlowResult.incorrect(interactionId);
        }

        boolean alreadySolved = questionAttemptRecorder.isAlreadySolved(studentProfile.getId(), question.getId());

        if (alreadySolved) {
            log.info("[Trace: {}] Student {} attempted already solved question {}",
                    interactionId, studentProfile.getId(), question.getId());
            recordAttempt(studentProfile, question, userAnswer, true, 0, timestamp, interactionId);
            return QuestionFlowResult.alreadySolved(interactionId);
        }

        return processCorrectAnswer(studentProfile, question, userAnswer, timestamp, interactionId);
    }

    protected QuestionFlowResult processCorrectAnswer(
            StudentProfileEntity studentProfile,
            QuestionEntity question,
            String userAnswer,
            Instant timestamp,
            UUID interactionId
    ) {
        int rawPoints = question.getPoints();
        ProgressionResult progressionResult = progressionStrategy.applyProgression(studentProfile, rawPoints, timestamp, interactionId);

        int earnedXp = progressionResult.xpEarned();

        recordAttempt(studentProfile, question, userAnswer, true, earnedXp, timestamp, interactionId);

        if (progressionResult.levelUp()) {
            log.info("[Trace: {}] Student {} leveled up from {} to {}",
                    interactionId, studentProfile.getId(), progressionResult.levelBefore(), progressionResult.levelAfter());
        }

        log.info("[Trace: {}] Student {} solved question {} and earned {} XP",
                interactionId, studentProfile.getId(), question.getId(), earnedXp);

        return QuestionFlowResult.solved(earnedXp, progressionResult, interactionId);
    }

    protected void recordAttempt(
            StudentProfileEntity studentProfile,
            QuestionEntity question,
            String userAnswer,
            boolean isCorrect,
            int earnedPoints,
            Instant timestamp,
            UUID interactionId
    ) {
        questionAttemptRecorder.recordAttempt(
                studentProfile,
                question,
                userAnswer,
                isCorrect,
                earnedPoints,
                getAttemptType(),
                timestamp,
                interactionId
        );
    }

    protected abstract ru.ildar.schoolpoint.question.enums.QuestionAttemptType getAttemptType();
}
