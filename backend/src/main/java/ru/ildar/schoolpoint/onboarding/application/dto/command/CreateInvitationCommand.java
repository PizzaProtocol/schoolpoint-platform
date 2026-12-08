package ru.ildar.schoolpoint.onboarding.application.dto.command;

import jakarta.validation.constraints.NotNull;
import ru.ildar.schoolpoint.onboarding.application.validation.ValidInvitationExpiration;
import ru.ildar.schoolpoint.onboarding.domain.model.InvitationMode;
import ru.ildar.schoolpoint.onboarding.domain.model.InvitationTargetRole;
import ru.ildar.schoolpoint.onboarding.domain.model.InvitationType;

/**
 * Create invitation command.
 * 
 * <p>CRITICAL: Role is determined by invitation targetRole, set by admin.
 * User cannot influence this - prevents privilege escalation.
 * 
 * <p>Expiration validation depends on invitation type:
 * - TRIAL: trialDurationDays is required, must be integer 1-90
 * - REGISTRATION: trialDurationDays must be null
 * 
 * <p>Email requirement depends on mode:
 * - PERSONAL: email is required (invitation for specific user)
 * - GROUP: email is optional (shared link for multiple users)
 * 
 * <p>Email format validation is performed in service layer when email is present.
 * 
 * <p>Invitation link expiry (expiresAt) is calculated server-side:
 * - Always 7 days (DEFAULT_LINK_EXPIRY_DAYS), independent of trial duration
 * - Trial duration (trialDurationDays) starts at acceptance, not at creation
 */
@ValidInvitationExpiration(
    invitationTypeField = "type",
    trialDurationDaysField = "trialDurationDays"
)
public record CreateInvitationCommand(
    String email,
    
    @NotNull
    InvitationType type,
    
    @NotNull
    InvitationMode mode,
    
    @NotNull
    InvitationTargetRole targetRole,
    
    @NotNull
    Long organizationId,
    
    String message,
    
    Integer trialDurationDays,
    
    Integer maxUsages
) {
    /**
     * Validates email requirement based on mode.
     * PERSONAL: email must be present and non-blank.
     * GROUP: email is optional.
     */
    public void validateEmailRequirement() {
        if (mode == InvitationMode.PERSONAL) {
            if (email == null || email.isBlank()) {
                throw new IllegalArgumentException("PERSONAL invitations require email");
            }
        }
        // GROUP: email is optional, no validation needed
    }
    
    /**
     * Validates email format when present.
     * Delegates to standard email pattern validation.
     */
    public void validateEmailFormat() {
        if (email != null && !email.isBlank()) {
            String emailPattern = "^[A-Za-z0-9+_.-]+@[A-Za-z0-9.-]+$";
            if (!email.matches(emailPattern)) {
                throw new IllegalArgumentException("Invalid email format");
            }
        }
    }
    
    /**
     * Validates maxUsages requirement based on mode.
     * PERSONAL: maxUsages must be null.
     * GROUP: maxUsages must be >= 1.
     */
    public void validateMaxUsages() {
        if (mode == InvitationMode.PERSONAL) {
            if (maxUsages != null) {
                throw new IllegalArgumentException("maxUsages is only allowed for GROUP invitations");
            }
        } else { // GROUP
            if (maxUsages == null || maxUsages < 1) {
                throw new IllegalArgumentException("GROUP invitations require maxUsages >= 1");
            }
        }
    }
}
