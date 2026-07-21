package ru.ildar.schoolpoint.user.provisioning;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.user.identity.validation.ValidEmailIfPresent;
import ru.ildar.schoolpoint.user.identity.validation.ValidUsername;

import java.util.Collections;
import java.util.Set;

public record CreateUserByAdminRequest(
    @ValidUsername
    @NotBlank
    String username,

    @ValidEmailIfPresent
    String email,

    @NotBlank @Size(min = 6, max = 100)
    String password,

    @NotBlank @Size(min = 2, max = 50)
    String displayName,

    @NotNull
    RoleCode roleCode,

    Set<String> permissions
) {
    public CreateUserByAdminRequest(
            String username,
            String email,
            String password,
            String displayName,
            RoleCode roleCode) {
        this(username, email, password, displayName, roleCode, Collections.emptySet());
    }
}
