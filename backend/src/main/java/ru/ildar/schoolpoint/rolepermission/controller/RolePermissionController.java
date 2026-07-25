package ru.ildar.schoolpoint.rolepermission.controller;

import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.rolepermission.dto.ReplaceRolePermissionsRequest;
import ru.ildar.schoolpoint.rolepermission.dto.RolePermissionsResponse;
import ru.ildar.schoolpoint.rolepermission.dto.RolePermissionsSnapshotResponse;
import ru.ildar.schoolpoint.rolepermission.service.RolePermissionService;

@RestController
@RequestMapping("/api/v1/roles")
public class RolePermissionController {

    private final RolePermissionService rolePermissionService;

    public RolePermissionController(RolePermissionService rolePermissionService) {
        this.rolePermissionService = rolePermissionService;
    }

    @GetMapping("/{roleCode}/permissions")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).ROLE_ASSIGN)")
    public ResponseEntity<RolePermissionsResponse> getRolePermissions(@PathVariable RoleCode roleCode) {
        return ResponseEntity.ok(rolePermissionService.getRolePermissions(roleCode));
    }

    @PutMapping("/{roleId}/permissions")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).ROLE_ASSIGN)")
    public ResponseEntity<RolePermissionsSnapshotResponse> replaceRolePermissions(
            @PathVariable Long roleId,
            @Valid @RequestBody ReplaceRolePermissionsRequest request,
            @AuthenticationPrincipal CurrentUser currentUser) {
        RolePermissionsSnapshotResponse response = rolePermissionService.replaceRolePermissions(
                roleId,
                request.permissionIds(),
                currentUser.userId(),
                currentUser.username(),
                currentUser.roles());
        return ResponseEntity.ok(response);
    }
}
