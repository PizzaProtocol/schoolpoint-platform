package ru.ildar.schoolpoint.question.dto;

import ru.ildar.schoolpoint.question.entity.QuestionDifficulty;
import ru.ildar.schoolpoint.question.enums.QuestionFlowType;

public record QuestionAdminResponse(
    Long id,
    Long subjectId,
    String subjectName,
    String question,
    String questionType,
    String correctAnswer,
    Integer points,
    boolean active,
    QuestionDifficulty difficulty,
    QuestionFlowType flowType
) {}
