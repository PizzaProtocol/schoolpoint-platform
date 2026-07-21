package ru.ildar.schoolpoint.dictionary.gradescale.dto;

public record PatchGradeScaleRequest(
        String code,
        String name,
        Integer minValue,
        Integer maxValue,
        Boolean active
) {
}