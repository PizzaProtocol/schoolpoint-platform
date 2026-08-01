package ru.ildar.schoolpoint.approval.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.approval.dto.validation.ValidJson;
import ru.ildar.schoolpoint.approval.enums.Operation;

@Getter
@NoArgsConstructor
@AllArgsConstructor
public class CreateApprovalRequest {

    @NotBlank(message = "Resource type must not be blank")
    @Size(max = 100)
    private String resourceType;

    @NotNull(message = "Operation must not be null")
    private Operation operation;

    @NotBlank(message = "Title must not be blank")
    @Size(max = 200)
    private String title;

    @Size(max = 2000)
    private String description;

    @ValidJson
    private String payload;

    private Long targetResourceId;
}
