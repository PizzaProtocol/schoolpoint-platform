package ru.ildar.schoolpoint.onboarding.dto;

import jakarta.validation.constraints.NotNull;
import java.util.Map;

public record QuizSubmitRequest(
    @NotNull Map<Long, String> answers // questionId -> selectedAnswer
) {}