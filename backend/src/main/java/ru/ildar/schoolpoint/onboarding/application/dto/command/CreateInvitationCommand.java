package ru.ildar.schoolpoint.onboarding.application.dto.command;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import ru.ildar.schoolpoint.onboarding.domain.model.InvitationType;

import java.time.LocalDateTime;

/**
 * Create invitation command.
 * 
 * <p>CRITICAL: Role is determined by invitation type, set by admin.
 * User cannot influence this - prevents privilege escalation.
 */
public record CreateInvitationCommand(
    @NotBlank @Email
    String email,
    
    @NotNull
    InvitationType type,
    
    @NotNull
    Long organizationId,
    
    String message,
    
    LocalDateTime expiresAt
) {}
