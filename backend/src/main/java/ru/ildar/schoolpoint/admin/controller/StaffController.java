package ru.ildar.schoolpoint.admin.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import ru.ildar.schoolpoint.admin.dto.StaffDetailsResponse;
import ru.ildar.schoolpoint.admin.dto.StaffStatsResponse;
import ru.ildar.schoolpoint.admin.service.StaffService;
import ru.ildar.schoolpoint.user.dto.PasswordResetRequest;
import ru.ildar.schoolpoint.user.dto.PasswordResetResponse;
import ru.ildar.schoolpoint.user.service.PasswordResetService;
import ru.ildar.schoolpoint.admin.service.StaffService;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.authorization.security.service.RoleAssignmentService;
import ru.ildar.schoolpoint.user.dto.response.UserListItemResponse;

@Tag(name = "Platform Staff", description = "Platform staff management endpoints")
@RestController
@RequestMapping("/api/v1/admin/staff")
public class StaffController {

    private final StaffService staffService;
    private final RoleAssignmentService roleAssignmentService;
    private final PasswordResetService passwordResetService;

    public StaffController(StaffService staffService,
                           RoleAssignmentService roleAssignmentService,
                           PasswordResetService passwordResetService) {
        this.staffService = staffService;
        this.roleAssignmentService = roleAssignmentService;
        this.passwordResetService = passwordResetService;
    }

    @Operation(summary = "Get paginated list of platform staff",
               description = "Returns users with platform staff roles")
    @GetMapping
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).USER_VIEW)")
    public ResponseEntity<Page<UserListItemResponse>> getStaff(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String status,
            @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable) {
        return ResponseEntity.ok(staffService.getStaff(search, status, pageable));
    }

    @Operation(summary = "Get staff member details",
               description = "Returns detailed profile including password status for security audit.")
    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).USER_VIEW)")
    public ResponseEntity<StaffDetailsResponse> getStaffMember(@PathVariable Long id) {
        return ResponseEntity.ok(staffService.getStaffMember(id));
    }

    @Operation(summary = "Get platform staff statistics")
    @GetMapping("/stats")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).USER_VIEW)")
    public ResponseEntity<StaffStatsResponse> getStats() {
        return ResponseEntity.ok(staffService.getStats());
    }

    @Operation(summary = "Assign a platform staff role to a user",
               description = "Assigns a platform staff role to the specified user.")
    @PostMapping
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).ROLE_ASSIGN)")
    public ResponseEntity<Void> assignStaffRole(
            CurrentUser currentUser,
            @RequestParam Long userId,
            @RequestParam RoleCode roleCode) {
        staffService.assignStaffRole(userId, roleCode, currentUser.userId(), currentUser.username());
        return ResponseEntity.status(HttpStatus.CREATED).build();
    }

    @Operation(summary = "Remove a staff role from a user",
               description = "Removes a platform staff role from the user.")
    @DeleteMapping("/{userId}/roles/{roleCode}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).ROLE_ASSIGN)")
    public ResponseEntity<Void> removeStaffRole(
            CurrentUser currentUser,
            @PathVariable Long userId,
            @PathVariable RoleCode roleCode) {
        roleAssignmentService.removeRole(userId, roleCode, currentUser.userId(), currentUser.username());
        return ResponseEntity.noContent().build();
    }

    @Operation(summary = "Reset staff member password",
               description = "Sets a new password for the staff member, invalidates all active JWT tokens, "
                       + "and sets mustChangePassword=true. Actor cannot reset own password. "
                       + "Requires USER_RESET_PASSWORD permission.")
    @PostMapping("/{userId}/password-reset")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).USER_RESET_PASSWORD)")
    public ResponseEntity<PasswordResetResponse> resetPassword(
            @PathVariable Long userId,
            @Valid @RequestBody PasswordResetRequest request,
            CurrentUser currentUser
    ) {
        PasswordResetResponse response = passwordResetService.resetPassword(
                currentUser.userId(), currentUser.username(), userId, request.newPassword());
        return ResponseEntity.ok(response);
    }

    @Operation(summary = "Block staff member (not yet implemented)")
    @PostMapping("/{id}/block")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).USER_DEACTIVATE)")
    public ResponseEntity<Void> blockStaff(@PathVariable Long id) {
        return ResponseEntity.status(HttpStatus.NOT_IMPLEMENTED).build();
    }

    @Operation(summary = "Unblock staff member (not yet implemented)")
    @PostMapping("/{id}/unblock")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).USER_ACTIVATE)")
    public ResponseEntity<Void> unblockStaff(@PathVariable Long id) {
        return ResponseEntity.status(HttpStatus.NOT_IMPLEMENTED).build();
    }

    @Operation(summary = "Force logout staff member (not yet implemented)")
    @PostMapping("/{id}/force-logout")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).USER_FORCE_LOGOUT)")
    public ResponseEntity<Void> forceLogout(@PathVariable Long id) {
        return ResponseEntity.status(HttpStatus.NOT_IMPLEMENTED).build();
    }

    @Operation(summary = "Get staff activity log (not yet implemented)")
    @GetMapping("/{id}/activity")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).AUDIT_VIEW)")
    public ResponseEntity<Void> getActivity(@PathVariable Long id) {
        return ResponseEntity.status(HttpStatus.NOT_IMPLEMENTED).build();
    }

    @Operation(summary = "Get staff active sessions (not yet implemented)")
    @GetMapping("/{id}/sessions")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).AUDIT_VIEW)")
    public ResponseEntity<Void> getSessions(@PathVariable Long id) {
        return ResponseEntity.status(HttpStatus.NOT_IMPLEMENTED).build();
    }
}
