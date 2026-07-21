package ru.ildar.schoolpoint.question.flow;

import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.question.enums.QuestionAttemptType;
import ru.ildar.schoolpoint.question.service.ExactQuestionAnswerChecker;
import ru.ildar.schoolpoint.question.service.QuestionAttemptRecorder;
import ru.ildar.schoolpoint.question.strategy.LearningProgressionStrategy;

@Slf4j
@Component
public class LearningQuestionFlowProcessor extends AbstractQuestionFlowProcessor {

    public LearningQuestionFlowProcessor(
            ExactQuestionAnswerChecker exactQuestionAnswerChecker,
            QuestionAttemptRecorder questionAttemptRecorder,
            LearningProgressionStrategy learningProgressionStrategy
    ) {
        super(exactQuestionAnswerChecker, questionAttemptRecorder, learningProgressionStrategy);
    }

    @Override
    protected QuestionAttemptType getAttemptType() {
        return QuestionAttemptType.LEARNING;
    }
}
