package ru.ildar.schoolpoint.user.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Positive;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.auth.service.EmailVerificationService;
import ru.ildar.schoolpoint.common.exception.ErrorResponse;
import ru.ildar.schoolpoint.user.dto.StatusChangeRequest;
import ru.ildar.schoolpoint.user.service.UserStatusService;

@Tag(name = "User Status Management")
@RestController
@RequestMapping("/api/v1/users/{id}")
@RequiredArgsConstructor
public class UserStatusController {

    private final UserStatusService userStatusService;
    private final EmailVerificationService emailVerificationService;

    @Operation(summary = "Lock a user (set status to BLOCKED)")
    @PostMapping("/lock")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).USER_DEACTIVATE)")
    public ResponseEntity<Void> lockUser(@PathVariable Long id,
                                          @Valid @RequestBody StatusChangeRequest request,
                                          CurrentUser currentUser) {
        userStatusService.lockUser(id, currentUser.userId(), request.reason());
        return ResponseEntity.noContent().build();
    }

    @Operation(summary = "Unlock a blocked user")
    @PostMapping("/unlock")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).USER_ACTIVATE)")
    public ResponseEntity<Void> unlockUser(@PathVariable Long id, CurrentUser currentUser) {
        userStatusService.unlockUser(id, currentUser.userId());
        return ResponseEntity.noContent().build();
    }

    @Operation(summary = "Soft-delete a user")
    @PostMapping("/delete")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).USER_DELETE)")
    public ResponseEntity<Void> deleteUser(@PathVariable Long id,
                                            @Valid @RequestBody StatusChangeRequest request,
                                            CurrentUser currentUser) {
        userStatusService.deleteUser(id, currentUser.userId(), request.reason());
        return ResponseEntity.noContent().build();
    }

    @Operation(summary = "Restore a deleted user")
    @PostMapping("/restore")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).USER_ACTIVATE)")
    public ResponseEntity<Void> restoreUser(@PathVariable Long id, CurrentUser currentUser) {
        userStatusService.restoreUser(id, currentUser.userId());
        return ResponseEntity.noContent().build();
    }

    @Operation(summary = "Manually verify user email")
    @ApiResponses({
        @ApiResponse(responseCode = "204", description = "Email verified successfully"),
        @ApiResponse(responseCode = "400", description = "Invalid request",
            content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(responseCode = "403", description = "Forbidden — insufficient permissions",
            content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(responseCode = "404", description = "User not found",
            content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(responseCode = "409", description = "Email already verified",
            content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    })
    @PostMapping("/verify-email")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).USER_EMAIL_VERIFY)")
    public ResponseEntity<Void> verifyByAdmin(@PathVariable @Positive Long id) {
        emailVerificationService.verifyByAdmin(id);
        return ResponseEntity.noContent().build();
    }
}
