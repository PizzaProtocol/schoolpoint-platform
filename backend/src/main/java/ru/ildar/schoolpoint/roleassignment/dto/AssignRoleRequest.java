package ru.ildar.schoolpoint.roleassignment.dto;

import jakarta.validation.constraints.NotNull;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;

public record AssignRoleRequest(
    @NotNull(message = "roleCode must not be null")
    RoleCode roleCode
) {
}
