package ru.ildar.schoolpoint.dictionary.gradelevel.dto;

public record GradeLevelResponse(
    Long id,
    String code,
    String name,
    Integer level,
    Boolean active
) {}
