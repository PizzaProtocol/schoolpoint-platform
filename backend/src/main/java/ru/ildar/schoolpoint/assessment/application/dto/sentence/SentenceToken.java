package ru.ildar.schoolpoint.assessment.application.dto.sentence;

import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.constraints.NotBlank;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record SentenceToken(
        @NotBlank String id,
        @NotBlank String text
) {
}
