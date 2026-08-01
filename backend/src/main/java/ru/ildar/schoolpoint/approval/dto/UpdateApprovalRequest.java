package ru.ildar.schoolpoint.approval.dto;

import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.approval.dto.validation.ValidJson;

@Getter
@NoArgsConstructor
@AllArgsConstructor
public class UpdateApprovalRequest {

    @Size(max = 200)
    private String title;

    @Size(max = 2000)
    private String description;

    @ValidJson
    private String payload;
}
