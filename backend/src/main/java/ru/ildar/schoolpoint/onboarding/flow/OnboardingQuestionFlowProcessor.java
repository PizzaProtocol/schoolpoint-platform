package ru.ildar.schoolpoint.onboarding.flow;

import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.onboarding.strategy.OnboardingProgressionStrategy;
import ru.ildar.schoolpoint.question.enums.QuestionAttemptType;
import ru.ildar.schoolpoint.question.flow.AbstractQuestionFlowProcessor;
import ru.ildar.schoolpoint.question.service.ExactQuestionAnswerChecker;
import ru.ildar.schoolpoint.question.service.QuestionAttemptRecorder;

@Slf4j
@Component
public class OnboardingQuestionFlowProcessor extends AbstractQuestionFlowProcessor {

    public OnboardingQuestionFlowProcessor(
            ExactQuestionAnswerChecker exactQuestionAnswerChecker,
            QuestionAttemptRecorder questionAttemptRecorder,
            OnboardingProgressionStrategy onboardingProgressionStrategy
    ) {
        super(exactQuestionAnswerChecker, questionAttemptRecorder, onboardingProgressionStrategy);
    }

    @Override
    protected QuestionAttemptType getAttemptType() {
        return QuestionAttemptType.ONBOARDING;
    }
}
