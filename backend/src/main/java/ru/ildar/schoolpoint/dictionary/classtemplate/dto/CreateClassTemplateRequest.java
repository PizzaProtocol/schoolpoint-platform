package ru.ildar.schoolpoint.dictionary.classtemplate.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

public record CreateClassTemplateRequest(
        @NotNull @Positive Long gradeLevelId,
        @NotNull @Positive Long classLetterId
) {
}
