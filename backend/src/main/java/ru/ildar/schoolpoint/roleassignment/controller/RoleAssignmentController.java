package ru.ildar.schoolpoint.roleassignment.controller;

import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.authorization.security.service.RoleAssignmentService;
import ru.ildar.schoolpoint.roleassignment.dto.AssignRoleRequest;
import ru.ildar.schoolpoint.roleassignment.dto.RoleAssignmentResponse;
import ru.ildar.schoolpoint.roleassignment.dto.RoleDetailsResponse;
import ru.ildar.schoolpoint.roleassignment.dto.UserSearchResponse;

@RestController
@RequestMapping("/api/v1")
public class RoleAssignmentController {

    private final RoleAssignmentService roleAssignmentService;

    public RoleAssignmentController(RoleAssignmentService roleAssignmentService) {
        this.roleAssignmentService = roleAssignmentService;
    }

    @GetMapping("/users/search")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).ROLE_VIEW)")
    public ResponseEntity<Page<UserSearchResponse>> searchUsers(
            @RequestParam(required = false) String q,
            @PageableDefault(size = 20) Pageable pageable) {
        Page<UserSearchResponse> result = roleAssignmentService.searchUsers(q, pageable);
        return ResponseEntity.ok(result);
    }

    @GetMapping("/users/{userId}/role-assignment")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).ROLE_VIEW)")
    public ResponseEntity<RoleAssignmentResponse> getRoleAssignment(
            @PathVariable Long userId) {
        RoleAssignmentResponse response = roleAssignmentService.getRoleAssignment(userId);
        return ResponseEntity.ok(response);
    }

    @PostMapping("/users/{userId}/roles")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).ROLE_ASSIGN)")
    public ResponseEntity<Void> assignRole(
            @PathVariable Long userId,
            @Valid @RequestBody AssignRoleRequest request,
            @AuthenticationPrincipal CurrentUser currentUser) {
        roleAssignmentService.assignRole(userId, request.roleCode(), currentUser.userId(), currentUser.username());
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/users/{userId}/roles/{roleCode}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).ROLE_ASSIGN)")
    public ResponseEntity<Void> removeRole(
            @PathVariable Long userId,
            @PathVariable RoleCode roleCode,
            @AuthenticationPrincipal CurrentUser currentUser) {
        roleAssignmentService.removeRole(userId, roleCode, currentUser.userId(), currentUser.username());
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/roles/code/{roleCode}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).ROLE_VIEW)")
    public ResponseEntity<RoleDetailsResponse> getRoleDetails(
            @PathVariable RoleCode roleCode) {
        RoleDetailsResponse response = roleAssignmentService.getRoleDetails(roleCode);
        return ResponseEntity.ok(response);
    }
}
