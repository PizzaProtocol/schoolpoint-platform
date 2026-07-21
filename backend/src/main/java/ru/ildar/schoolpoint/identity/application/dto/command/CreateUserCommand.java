package ru.ildar.schoolpoint.identity.application.dto.command;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import ru.ildar.schoolpoint.user.entity.Gender;
import ru.ildar.schoolpoint.user.identity.validation.ValidEmailIfPresent;
import ru.ildar.schoolpoint.user.identity.validation.ValidUsername;

/**
 * Generic user creation command.
 * 
 * <p>CRITICAL: No role field - role is determined by context:
 * - Student self-registration → STUDENT role assigned via membership
 * - Invitation acceptance → Role from invitation type
 * 
 * <p>Role NEVER comes from request body.
 */
public record CreateUserCommand(
    @ValidEmailIfPresent
    String email,
    
    @ValidUsername
    String username,
    
    @NotBlank @Size(min = 6, max = 100)
    String password,
    
    @NotBlank @Size(min = 2, max = 50)
    String displayName,
    
    Integer gradeLevel,
    
    Gender gender,
    
    String avatarUrl
) {}
