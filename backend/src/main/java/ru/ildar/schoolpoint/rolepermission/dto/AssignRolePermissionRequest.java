package ru.ildar.schoolpoint.rolepermission.dto;

import jakarta.validation.constraints.NotBlank;

public record AssignRolePermissionRequest(
    @NotBlank(message = "permissionCode must not be blank")
    String permissionCode
) {
}
