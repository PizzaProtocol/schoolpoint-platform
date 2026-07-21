package ru.ildar.schoolpoint.dictionary.gradescale.dto;

public record GradeScaleResponse(
        Long id,
        String code,
        String name,
        Integer minValue,
        Integer maxValue,
        Boolean active
) {
}
