package ru.ildar.schoolpoint.assessment.application.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

import java.util.UUID;

public record AddQuestionRequest(
        @NotNull UUID questionVersionId,
        @Positive int orderNumber,
        @Positive Integer customPoints,
        @Positive Integer xpReward,
        boolean required
) {
}
