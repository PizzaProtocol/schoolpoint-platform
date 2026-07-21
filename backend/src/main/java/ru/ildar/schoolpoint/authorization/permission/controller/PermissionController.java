package ru.ildar.schoolpoint.authorization.permission.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.authorization.permission.dto.PermissionCatalogResponse;
import ru.ildar.schoolpoint.authorization.permission.service.PermissionCatalogService;

@RestController
@RequestMapping("/api/v1/permissions")
public class PermissionController {

    private final PermissionCatalogService permissionCatalogService;

    public PermissionController(PermissionCatalogService permissionCatalogService) {
        this.permissionCatalogService = permissionCatalogService;
    }

    @GetMapping
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PERMISSION_VIEW)")
    public ResponseEntity<PermissionCatalogResponse> getPermissionCatalog() {
        return ResponseEntity.ok(permissionCatalogService.getActivePermissionCatalog());
    }
}
