package ru.ildar.schoolpoint.identity.application.controller;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.identity.application.dto.command.*;
import ru.ildar.schoolpoint.identity.application.dto.response.*;
import ru.ildar.schoolpoint.identity.application.service.IdentityService;

/**
 * Identity controller.
 * 
 * <p>Responsibilities:
 * - User authentication (login)
 * - Email verification
 * - Password lifecycle (reset, change)
 * - Current user info
 * 
 * <p>CRITICAL: This controller does NOT handle:
 * - Teacher/Parent registration (invitation-only via onboarding context)
 * - Role assignment (belongs to organization context)
 * - Organization membership (belongs to organization context)
 * - Invitation management (belongs to onboarding context)
 */
@RestController
@RequestMapping({"/api/v1/identity", "/api/v1/auth"})
@RequiredArgsConstructor
public class IdentityController {

    private static final Logger log = LoggerFactory.getLogger(IdentityController.class);

    private final IdentityService identityService;

    /**
     * Login endpoint.
     * 
     * <p>Public endpoint for user authentication.
     */
    @PostMapping("/login")
    public ResponseEntity<LoginResponse> login(@Valid @RequestBody LoginCommand command,
                                                HttpServletRequest request) {
        String clientIp = extractClientIp(request);
        LoginResponse response = identityService.login(command, clientIp);
        return ResponseEntity.ok(response);
    }

    private static String extractClientIp(HttpServletRequest request) {
        String xForwardedFor = request.getHeader("X-Forwarded-For");
        if (xForwardedFor != null && !xForwardedFor.isBlank()) {
            return xForwardedFor.split(",")[0].trim();
        }
        String xRealIp = request.getHeader("X-Real-IP");
        if (xRealIp != null && !xRealIp.isBlank()) {
            return xRealIp.trim();
        }
        return request.getRemoteAddr();
    }

    /**
     * Request password reset.
     * 
     * <p>Public endpoint for password reset request.
     */
    @PostMapping("/password/reset/request")
    public ResponseEntity<?> requestPasswordReset(
            @Valid @RequestBody PasswordResetRequestCommand command) {
        identityService.requestPasswordReset(command);
        return ResponseEntity.ok().build();
    }

    /**
     * Confirm password reset.
     * 
     * <p>Public endpoint for password reset confirmation.
     */
    @PostMapping("/password/reset/confirm")
    public ResponseEntity<?> confirmPasswordReset(
            @Valid @RequestBody PasswordResetConfirmCommand command) {
        identityService.confirmPasswordReset(command);
        return ResponseEntity.ok().build();
    }

    /**
     * Change password.
     *
     * <p>Authenticated endpoint for password change.
     */
    @PostMapping("/password/change")
    public ResponseEntity<?> changePassword(
            @Valid @RequestBody ChangePasswordCommand command,
            CurrentUser currentUser) {
        log.info("[PASSWORD_CHANGE] request received: userId={}, payload={}", currentUser.userId(), command);
        identityService.changePassword(currentUser.userId(), command);
        return ResponseEntity.ok().build();
    }

    /**
      * Change password (mandatory password change flow).
      *
      * <p>Authenticated endpoint for users with mustChangePassword=true.
      * This endpoint is explicitly registered in SecurityOperationRegistry
      * as PASSWORD_CHANGE capability to allow access during mandatory password change.
      *
      * <p>Unlike the regular password change endpoint, this does NOT require
      * currentPassword because the user has already been authenticated.
      */
    @PostMapping("/change-password-required")
    public ResponseEntity<LoginResponse> changePasswordRequired(
            @Valid @RequestBody ChangePasswordRequiredCommand command,
            CurrentUser currentUser) {
        log.info("[MANDATORY_PW_CHANGE] request received: userId={}, payload={}", currentUser.userId(), command);
        LoginResponse response = identityService.changePasswordRequired(currentUser.userId(), command);
        return ResponseEntity.ok(response);
    }

    /**
     * Get current user identity.
     *
     * <p>Returns the current user's identity, role, and full permission
     * metadata. Single source of truth: the {@code permissions} and
     * {@code role_permissions} tables.
     */
    @GetMapping("/me")
    public ResponseEntity<IdentityResponse> getCurrentUser(CurrentUser currentUser) {
        IdentityResponse response = identityService.getIdentity(currentUser.userId());
        return ResponseEntity.ok(response);
    }
}
