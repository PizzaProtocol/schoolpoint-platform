package ru.ildar.schoolpoint.approval.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.approval.enums.ApprovalAction;

@Getter
@NoArgsConstructor
@AllArgsConstructor
public class TransitionRequest {

    @NotNull(message = "Action must not be null")
    private ApprovalAction action;

    @Size(max = 2000)
    private String comment;
}
