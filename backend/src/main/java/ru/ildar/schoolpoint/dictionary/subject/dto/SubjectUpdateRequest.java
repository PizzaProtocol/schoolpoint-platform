package ru.ildar.schoolpoint.dictionary.subject.dto;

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
public class SubjectUpdateRequest {

    @NotBlank(message = "{validation.subject.name.blank}")
    @Size(max = 100, message = "{validation.subject.name.size}")
    private String name;

    @NotNull(message = "{validation.subject.typeId.null}")
    private Long subjectTypeId;

    @NotNull(message = "{validation.subject.sortOrder.null}")
    @Positive(message = "{validation.subject.sortOrder.positive}")
    private Integer sortOrder;

    @Positive(message = "{validation.subject.learningAreaId.positive}")
    private Long learningAreaId;
}
