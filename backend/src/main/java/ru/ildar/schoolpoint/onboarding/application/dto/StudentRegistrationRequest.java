package ru.ildar.schoolpoint.onboarding.application.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * External DTO for student registration.
 * 
 * <p>This is the public API contract for student registration.
 * It is mapped to CreateUserCommand (Identity Context) internally.
 */
public record StudentRegistrationRequest(
    
    @NotBlank(message = "Email is required")
    @Email(message = "Email must be valid")
    String email,
    
    String username,
    
    @NotBlank(message = "Password is required")
    @Size(min = 8, max = 128, message = "Password must be between 8 and 128 characters")
    String password,
    
    @NotBlank(message = "Display name is required")
    @Size(max = 100, message = "Display name must not exceed 100 characters")
    String displayName,
    
    Integer gradeLevel,
    
    String gender,
    
    String avatarUrl
) {
}
