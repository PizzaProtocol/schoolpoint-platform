package ru.ildar.schoolpoint.setup.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import ru.ildar.schoolpoint.user.identity.validation.ValidUsername;

public record InitialAdminRequest(

    @ValidUsername
    String username,

    @NotBlank
    @Email
    String email,

    @NotBlank
    @Size(min = 8)
    String password,

    @NotBlank
    @Size(max = 255)
    String name
) {}
