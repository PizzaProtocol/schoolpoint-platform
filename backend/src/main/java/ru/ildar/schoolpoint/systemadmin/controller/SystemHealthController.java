package ru.ildar.schoolpoint.systemadmin.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.systemadmin.dto.SystemHealthResponse;
import ru.ildar.schoolpoint.systemadmin.service.SystemHealthService;

@Tag(name = "System Health")
@RestController
@RequiredArgsConstructor
public class SystemHealthController {

    private final SystemHealthService systemHealthService;

    @Operation(summary = "Get platform health status",
               description = "Returns the current health of the SYSTEM_ADMIN pool. Only SYSTEM_ADMIN users can access.")
    @GetMapping({"/api/v1/admin/system-health", "/api/v1/system-admin/health"})
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).SYSTEM_HEALTH_VIEW)")
    public ResponseEntity<SystemHealthResponse> getHealth() {
        return ResponseEntity.ok(systemHealthService.getHealth());
    }
}
