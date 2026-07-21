package ru.ildar.schoolpoint.question.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

public record CreateOptionRequest(
    @NotBlank @Size(max = 500)
    String text,
    boolean correct,
    @Positive
    int orderNumber
) {}
