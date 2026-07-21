package ru.ildar.schoolpoint.auth.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.auth.service.EmailVerificationService;
import ru.ildar.schoolpoint.common.exception.ErrorResponse;

/**
 * REST controller for self-service email verification operations.
 * <p>
 * Handles token-based email verification and verification email resending
 * for the currently authenticated user. Admin-initiated verification
 * is handled by {@code UserStatusController}.
 */
@Tag(name = "Email Verification")
@RestController
@RequestMapping("/api/v1/auth")
@RequiredArgsConstructor
@Validated
public class EmailVerificationController {

    private final EmailVerificationService emailVerificationService;

    @Operation(summary = "Verify email using token")
    @ApiResponses({
        @ApiResponse(responseCode = "204", description = "Email verified successfully"),
        @ApiResponse(responseCode = "400", description = "Invalid or expired verification token",
            content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(responseCode = "409", description = "Email already verified",
            content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    })
    @PostMapping("/verify-email")
    public ResponseEntity<Void> verifyEmail(@Valid @RequestBody VerifyTokenRequest request) {
        emailVerificationService.verifyEmail(request.token());
        return ResponseEntity.noContent().build();
    }

    @Operation(summary = "Resend verification email to authenticated user")
    @ApiResponses({
        @ApiResponse(responseCode = "204", description = "Verification email resent"),
        @ApiResponse(responseCode = "400", description = "Email already verified",
            content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(responseCode = "401", description = "Unauthorized — missing or invalid token",
            content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(responseCode = "404", description = "User not found",
            content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    })
    @PostMapping("/resend-verification")
    public ResponseEntity<Void> resendVerification(CurrentUser currentUser) {
        emailVerificationService.resendVerification(currentUser.userId());
        return ResponseEntity.noContent().build();
    }

    /**
     * Payload containing the email verification token received by the user.
     *
     * @param token The verification token string
     */
    @Schema(description = "Email verification token payload")
    public record VerifyTokenRequest(
        @Schema(description = "Email verification token received via email",
                example = "550e8400-e29b-41d4-a716-446655440000")
        @NotBlank(message = "Verification token must not be blank")
        String token
    ) {}
}
