package ru.ildar.schoolpoint.question.enums;

public enum QuestionAttemptType {
    ONBOARDING,
    LEARNING;

    public static QuestionAttemptType fromFlowType(QuestionFlowType flowType) {
        return flowType == QuestionFlowType.ONBOARDING ? ONBOARDING : LEARNING;
    }
}
