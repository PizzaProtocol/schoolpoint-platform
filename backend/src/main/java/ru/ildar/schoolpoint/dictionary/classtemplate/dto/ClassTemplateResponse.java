package ru.ildar.schoolpoint.dictionary.classtemplate.dto;

public record ClassTemplateResponse(
        Long id,
        Long gradeLevelId,
        String gradeLevelName,
        Long classLetterId,
        String classLetterName,
        String displayName,
        Boolean active
) {
}
