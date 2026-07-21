package ru.ildar.schoolpoint.dictionary.gradescale.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record CreateGradeScaleRequest(
        @NotNull
        @NotBlank
        String code,
        @NotNull
        @NotBlank
        String name,
        @NotNull
        @Min(0)
        Integer minValue,
        @NotNull
        @Max(100)
        Integer maxValue,
        @NotNull
        Boolean active

){
}
