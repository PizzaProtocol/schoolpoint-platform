package ru.ildar.schoolpoint.dictionary.classletter.dto;

public record ClassLetterResponse(
        Long id,
        String code,
        String name,
        int sortOrder,
        boolean active
) {
}
