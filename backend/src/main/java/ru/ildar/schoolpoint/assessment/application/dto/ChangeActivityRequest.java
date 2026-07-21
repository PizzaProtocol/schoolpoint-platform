package ru.ildar.schoolpoint.assessment.application.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

public record ChangeActivityRequest(
        @NotNull @Positive Long activityId
) {
}
