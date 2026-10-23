package ru.ildar.schoolpoint.assessment.application.dto.sentence;

import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record SentenceBuilderContent(
        @NotNull @Size(min = 2) @Valid List<SentenceToken> tokens,
        /**
         * Token ids in the order they are shown to the student. Optional: legacy
         * questions have no such field and keep the random per-request shuffle.
         * The canonical answer remains {@link #tokens}.
         */
        List<String> presentationOrder
) {
    /** Legacy constructor: no explicit presentation order (random shuffle). */
    public SentenceBuilderContent(List<SentenceToken> tokens) {
        this(tokens, null);
    }
}
