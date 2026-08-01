package ru.ildar.schoolpoint.education.application.dto;

import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.cmf.domain.enums.VisibilityScope;

@Getter
@NoArgsConstructor
@AllArgsConstructor
public class TopicVisibilityChangeRequest {

    @NotNull(message = "Visibility scope must not be null")
    private VisibilityScope visibilityScope;
}
