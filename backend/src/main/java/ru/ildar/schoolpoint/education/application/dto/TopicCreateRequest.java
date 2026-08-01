package ru.ildar.schoolpoint.education.application.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.cmf.domain.enums.VisibilityScope;

@Getter
@NoArgsConstructor
@AllArgsConstructor
public class TopicCreateRequest {

    @NotBlank(message = "Code must not be blank")
    @Size(max = 50, message = "Code must not exceed 50 characters")
    private String code;

    @NotBlank(message = "Title must not be blank")
    @Size(max = 255, message = "Title must not exceed 255 characters")
    private String title;

    private String description;

    @NotNull(message = "Sort order must not be null")
    @PositiveOrZero(message = "Sort order must be zero or positive")
    private Integer sortOrder;

    @PositiveOrZero(message = "Estimated hours must be zero or positive")
    private Integer estimatedHours;

    @NotNull(message = "Visibility scope must not be null")
    private VisibilityScope visibilityScope;
}
