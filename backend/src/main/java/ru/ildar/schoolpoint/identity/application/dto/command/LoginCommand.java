package ru.ildar.schoolpoint.identity.application.dto.command;

import com.fasterxml.jackson.annotation.JsonAlias;
import jakarta.validation.constraints.NotBlank;
import ru.ildar.schoolpoint.user.identity.validation.ValidEmailIfPresent;
import ru.ildar.schoolpoint.user.identity.validation.ValidUsername;

/**
 * Login command.
 * 
 * <p>Identifier can be username or email.
 */
public record LoginCommand(
    @NotBlank(message = "identifier (or username) не должно быть пустым")
    @JsonAlias({"username", "email"})
    String identifier,
    
    @NotBlank(message = "password не должно быть пустым")
    String password
) {}
