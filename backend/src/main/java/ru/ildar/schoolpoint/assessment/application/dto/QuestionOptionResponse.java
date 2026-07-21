package ru.ildar.schoolpoint.assessment.application.dto;

import java.util.UUID;

public record QuestionOptionResponse(
        UUID id,
        String text,
        boolean correct,
        int orderNumber
) {
}
