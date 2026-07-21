package ru.ildar.schoolpoint.user.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import ru.ildar.schoolpoint.auth.dto.CurrentUserResponse;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.user.dto.ChangePasswordRequest;
import ru.ildar.schoolpoint.user.dto.UpdateUserRequest;
import ru.ildar.schoolpoint.user.dto.response.UserDetailsResponse;
import ru.ildar.schoolpoint.user.dto.response.UserListItemResponse;
import ru.ildar.schoolpoint.user.dto.PasswordResetRequest;
import ru.ildar.schoolpoint.user.dto.PasswordResetResponse;
import ru.ildar.schoolpoint.user.service.PasswordResetService;
import ru.ildar.schoolpoint.user.dto.response.UserStatisticsResponse;
import ru.ildar.schoolpoint.user.service.AccountCredentialsService;
import ru.ildar.schoolpoint.user.service.UserManagementService;
import ru.ildar.schoolpoint.user.service.UserService;

@Tag(name = "User Management", description = "User management endpoints")
@RestController
@RequestMapping("/api/v1/users")
@RequiredArgsConstructor
public class UserController {

    private final UserService userService;
    private final AccountCredentialsService accountCredentialsService;
    private final UserManagementService userManagementService;
    private final PasswordResetService passwordResetService;

    @Operation(summary = "Get current user profile")
    @GetMapping("/me")
    public ResponseEntity<CurrentUserResponse> getCurrentUser(CurrentUser currentUser) {
        return ResponseEntity.ok(userService.getCurrentUserById(currentUser.userId()));
    }

    @Operation(summary = "Change current user password")
    @PatchMapping("/me/password")
    public ResponseEntity<Void> changePassword(CurrentUser currentUser,
                                               @Valid @RequestBody ChangePasswordRequest request) {
        accountCredentialsService.changePassword(currentUser, request);
        return ResponseEntity.noContent().build();
    }

    @Operation(summary = "Get paginated list of users")
    @GetMapping
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).USER_VIEW)")
    public ResponseEntity<Page<UserListItemResponse>> getUsers(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) RoleCode role,
            @RequestParam(required = false) String status,
            @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable) {
        return ResponseEntity.ok(userManagementService.getUsers(pageable, search, role, status));
    }

    @Operation(summary = "Get user details by ID")
    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).USER_VIEW)")
    public ResponseEntity<UserDetailsResponse> getUserById(@PathVariable Long id) {
        return ResponseEntity.ok(userManagementService.getUserById(id));
    }

    @Operation(summary = "Update user details",
               description = "Updates user profile fields. Only non-null fields are updated.")
    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).USER_EDIT)")
    public ResponseEntity<UserDetailsResponse> updateUser(
            @PathVariable Long id,
            @Valid @RequestBody UpdateUserRequest request) {
        return ResponseEntity.ok(userManagementService.updateUser(id, request));
    }

    @Operation(summary = "Get user statistics")
    @GetMapping("/statistics")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).USER_VIEW)")
    public ResponseEntity<UserStatisticsResponse> getStatistics() {
        return ResponseEntity.ok(userManagementService.getStatistics());
    }

    @Operation(summary = "Reset user password",
               description = "Sets a new password for the user, invalidates all active JWT tokens, "
                       + "and sets mustChangePassword=true. Actor cannot reset own password.")
    @PostMapping("/{id}/reset-password")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).USER_RESET_PASSWORD)")
    public ResponseEntity<PasswordResetResponse> resetUserPassword(
            @PathVariable Long id,
            @Valid @RequestBody PasswordResetRequest request,
            CurrentUser currentUser
    ) {
        PasswordResetResponse response = passwordResetService.resetPassword(
                currentUser.userId(), currentUser.username(), id, request.newPassword());
        return ResponseEntity.ok(response);
    }
}
