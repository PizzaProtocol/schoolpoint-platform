package ru.ildar.schoolpoint.systemadmin.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.systemadmin.dto.CreateSystemAdminRequest;
import ru.ildar.schoolpoint.systemadmin.dto.CreateSystemAdminResponse;
import ru.ildar.schoolpoint.systemadmin.service.SystemAdminManagementService;

@Tag(name = "System Admin Management")
@RestController
@RequestMapping("/api/v1/admin/system-admins")
@RequiredArgsConstructor
public class SystemAdminManagementController {

    private final SystemAdminManagementService systemAdminManagementService;

    @Operation(summary = "Create a new SYSTEM_ADMIN user",
               description = "Creates a new user with SYSTEM_ADMIN role. Only existing SYSTEM_ADMIN users can access.")
    @PostMapping
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).SYSTEM_ADMIN_CREATE)")
    public ResponseEntity<CreateSystemAdminResponse> createSystemAdmin(
            CurrentUser currentUser,
            @Valid @RequestBody CreateSystemAdminRequest request) {
        CreateSystemAdminResponse response = systemAdminManagementService.createSystemAdmin(
            request, currentUser.userId());
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @Operation(summary = "Resend invitation to a SYSTEM_ADMIN",
               description = "Generates a new activation token and resends the invitation email.")
    @PostMapping("/{id}/resend-invitation")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).SYSTEM_ADMIN_RESEND_INVITATION)")
    public ResponseEntity<Void> resendInvitation(
            CurrentUser currentUser,
            @PathVariable Long id) {
        systemAdminManagementService.resendInvitation(id, currentUser.userId());
        return ResponseEntity.noContent().build();
    }
}
