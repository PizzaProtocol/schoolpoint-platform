package ru.ildar.schoolpoint.cmf.application.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.cmf.domain.enums.ContentType;
import ru.ildar.schoolpoint.cmf.domain.enums.VisibilityScope;

@Getter
@NoArgsConstructor
@AllArgsConstructor
public class DraftCreateRequest {

    @NotNull(message = "Content type must not be null")
    private ContentType contentType;

    @NotNull(message = "Content ID must not be null")
    private Long contentId;

    @NotBlank(message = "Content data must not be blank")
    private String contentData;

    private VisibilityScope visibilityScope;
}
