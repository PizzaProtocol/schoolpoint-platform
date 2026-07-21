package ru.ildar.schoolpoint.onboarding.dto;

import java.util.List;

public record QuizQuestionResponse(
    Long id,
    String question,
    List<String> options
) {}