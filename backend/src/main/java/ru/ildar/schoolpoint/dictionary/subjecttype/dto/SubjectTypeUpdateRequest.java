package ru.ildar.schoolpoint.dictionary.subjecttype.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Getter
@NoArgsConstructor
@AllArgsConstructor
public class SubjectTypeUpdateRequest {

    @NotBlank(message = "{validation.subjecttype.name.blank}")
    @Size(max = 100, message = "{validation.subjecttype.name.size}")
    private String name;

    @NotNull(message = "{validation.subjecttype.sortOrder.null}")
    @Positive(message = "{validation.subjecttype.sortOrder.positive}")
    private Integer sortOrder;

    @NotNull
    private Boolean isActive;
}
