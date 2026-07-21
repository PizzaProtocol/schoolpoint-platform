package ru.ildar.schoolpoint.onboarding.application.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.onboarding.application.dto.command.AcceptInvitationRequest;
import ru.ildar.schoolpoint.onboarding.application.dto.command.CreateInvitationCommand;
import ru.ildar.schoolpoint.onboarding.application.dto.response.InvitationAcceptanceResponse;
import ru.ildar.schoolpoint.onboarding.application.dto.response.InvitationDetailsResponse;
import ru.ildar.schoolpoint.onboarding.application.dto.response.InvitationResponse;
import ru.ildar.schoolpoint.onboarding.application.service.InvitationService;
import ru.ildar.schoolpoint.onboarding.domain.InvitationTokenPolicy;

import java.util.Objects;

@Tag(name = "Invitations", description = "Onboarding invitation management")
@RestController
@RequestMapping("/api/v1/onboarding/invitations")
@RequiredArgsConstructor
@Validated
public class InvitationController {

    private static final int DEFAULT_PAGE_SIZE = 20;

    /*
     * Rate limiting for public token endpoints (GET /{token}, POST /{token}/accept,
     * POST /{token}/decline) is enforced at the servlet filter layer by
     * RateLimitingFilter. HTTP 429 responses are documented in Swagger but
     * never emitted by this controller.
     */

    private final InvitationService invitationService;

    @Operation(summary = "Create an invitation",
               description = "Creates a new onboarding invitation.")
    @ApiResponses({
        @ApiResponse(responseCode = "201", description = "Invitation created"),
        @ApiResponse(responseCode = "400", description = "Validation error"),
        @ApiResponse(responseCode = "403", description = "Access denied")
    })
    @PostMapping
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).INVITATION_CREATE)")
    public ResponseEntity<InvitationResponse> createInvitation(
            @Valid @RequestBody CreateInvitationCommand command,
            @AuthenticationPrincipal CurrentUser currentUser) {
        Objects.requireNonNull(currentUser, "Authentication is required to create invitations");
        InvitationResponse response = invitationService.createInvitation(command, currentUser.userId());
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @Operation(summary = "Get invitation details",
               description = "Returns public invitation details by token.")
    @ApiResponses({
        @ApiResponse(responseCode = "200", description = "Invitation details"),
        @ApiResponse(responseCode = "400", description = "Invalid token format"),
        @ApiResponse(responseCode = "404", description = "Invitation not found"),
        @ApiResponse(responseCode = "429", description = "Rate limit exceeded")
    })
    @GetMapping("/{token}")
    public ResponseEntity<InvitationDetailsResponse> getInvitation(
            @Pattern(regexp = InvitationTokenPolicy.REGEX, message = "Invalid invitation token format")
            @PathVariable String token) {
        return ResponseEntity.ok(invitationService.getInvitationDetails(token));
    }

    @Operation(summary = "Accept an invitation",
               description = "Accepts an invitation. For existing users, authentication is required.")
    @ApiResponses({
        @ApiResponse(responseCode = "200", description = "Invitation accepted"),
        @ApiResponse(responseCode = "400", description = "Validation error or expired invitation"),
        @ApiResponse(responseCode = "404", description = "Invitation not found"),
        @ApiResponse(responseCode = "409", description = "Invitation already processed"),
        @ApiResponse(responseCode = "429", description = "Rate limit exceeded")
    })
    @PostMapping("/{token}/accept")
    public ResponseEntity<InvitationAcceptanceResponse> acceptInvitation(
            @Pattern(regexp = InvitationTokenPolicy.REGEX, message = "Invalid invitation token format")
            @PathVariable String token,
            @Valid @RequestBody AcceptInvitationRequest request,
            @AuthenticationPrincipal CurrentUser currentUser) {
        return ResponseEntity.ok(invitationService.acceptInvitation(token, request, currentUser));
    }

    @Operation(summary = "Decline an invitation",
               description = "Declines an invitation by token.")
    @ApiResponses({
        @ApiResponse(responseCode = "204", description = "Invitation declined"),
        @ApiResponse(responseCode = "400", description = "Invalid token format"),
        @ApiResponse(responseCode = "404", description = "Invitation not found"),
        @ApiResponse(responseCode = "429", description = "Rate limit exceeded")
    })
    @PostMapping("/{token}/decline")
    public ResponseEntity<Void> declineInvitation(
            @Pattern(regexp = InvitationTokenPolicy.REGEX, message = "Invalid invitation token format")
            @PathVariable String token) {
        invitationService.declineInvitation(token);
        return ResponseEntity.noContent().build();
    }

    @Operation(summary = "Revoke an invitation",
               description = "Revokes a pending invitation by ID. Requires INVITATION_MANAGE authority.")
    @ApiResponses({
        @ApiResponse(responseCode = "204", description = "Invitation revoked"),
        @ApiResponse(responseCode = "403", description = "Access denied"),
        @ApiResponse(responseCode = "404", description = "Invitation not found")
    })
    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).INVITATION_REVOKE)")
    public ResponseEntity<Void> revokeInvitation(
            @Positive @PathVariable Long id,
            @AuthenticationPrincipal CurrentUser currentUser) {
        Objects.requireNonNull(currentUser, "Authentication is required to revoke invitations");
        invitationService.revokeInvitation(id, currentUser.userId());
        return ResponseEntity.noContent().build();
    }

    /*
     * Returns Spring Data Page<InvitationResponse> directly, which is the
     * standard SchoolPoint pattern for paginated REST endpoints. Page metadata
     * (content, totalElements, totalPages, number, size) is included in the
     * response and consumed by the admin UI.
     */
    @Operation(summary = "List invitations",
               description = "Returns paginated invitations for an organization.")
    @ApiResponses({
        @ApiResponse(responseCode = "200", description = "Paginated invitation list"),
        @ApiResponse(responseCode = "400", description = "Invalid organization ID or page size exceeds maximum"),
        @ApiResponse(responseCode = "403", description = "Access denied")
    })
    @GetMapping
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).INVITATION_VIEW)")
    public ResponseEntity<Page<InvitationResponse>> getInvitations(
            @Positive @RequestParam Long organizationId,
            @PageableDefault(size = DEFAULT_PAGE_SIZE, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable) {
        return ResponseEntity.ok(invitationService.getInvitationsByOrganization(organizationId, pageable));
    }
}