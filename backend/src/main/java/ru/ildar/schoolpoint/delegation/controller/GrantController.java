package ru.ildar.schoolpoint.delegation.controller;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Future;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.delegation.service.PermissionGrantService;

import java.time.Instant;

@RestController
@RequestMapping("/api/v1")
public class GrantController {

    private final PermissionGrantService grantService;

    public GrantController(PermissionGrantService grantService) {
        this.grantService = grantService;
    }

    public record GrantRequest(
        @NotNull Long userId,
        @NotNull Long permissionId,
        @NotNull @Future Instant expiresAt,
        @Size(max = 500, message = "reason must not exceed 500 characters")
        String reason
    ) {}

    public record GrantResponse(Long id, String permissionCode, boolean active, Instant expiresAt) {}

    @PostMapping("/permission-grants")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PERMISSION_GRANT)")
    public ResponseEntity<Void> grant(
            @Valid @RequestBody GrantRequest request,
            @AuthenticationPrincipal CurrentUser currentUser) {
        grantService.grantPermission(
            request.userId(), request.permissionId(), request.expiresAt(),
            request.reason(), currentUser.userId());
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/permission-grants/{grantId}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PERMISSION_REVOKE)")
    public ResponseEntity<Void> revoke(
            @PathVariable Long grantId,
            @AuthenticationPrincipal CurrentUser currentUser) {
        grantService.revokeGrant(grantId, currentUser.userId());
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/users/{userId}/permission-grants")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PERMISSION_VIEW)")
    public ResponseEntity<?> getUserGrants(@PathVariable Long userId) {
        var grants = grantService.getUserGrants(userId);
        var response = grants.stream()
            .map(g -> new GrantResponse(
                g.getId(), g.getPermission().getCode(), g.isActive(), g.getExpiresAt()))
            .toList();
        return ResponseEntity.ok(response);
    }
}
