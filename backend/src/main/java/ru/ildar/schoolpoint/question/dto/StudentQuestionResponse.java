package ru.ildar.schoolpoint.question.dto;

import ru.ildar.schoolpoint.question.enums.QuestionFlowType;

public record StudentQuestionResponse(
    Long id,
    String question,
    Integer points,
    QuestionFlowType flowType,
    Long subjectId,
    String subjectName
) {}
