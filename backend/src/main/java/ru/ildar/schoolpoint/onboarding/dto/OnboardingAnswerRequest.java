package ru.ildar.schoolpoint.onboarding.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;

import java.util.List;

public record OnboardingAnswerRequest(
    @NotEmpty(message = "answers list cannot be empty")
    List<@Valid OnboardingAnswer> answers
) {}
