package ru.ildar.schoolpoint.navigation.controller;

import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.navigation.dto.CreateNavigationItemRequest;
import ru.ildar.schoolpoint.navigation.dto.CreateNavigationModuleRequest;
import ru.ildar.schoolpoint.navigation.dto.MoveNavigationItemRequest;
import ru.ildar.schoolpoint.navigation.dto.NavigationItemAdminResponse;
import ru.ildar.schoolpoint.navigation.dto.NavigationModuleAdminResponse;
import ru.ildar.schoolpoint.navigation.dto.UpdateNavigationItemRequest;
import ru.ildar.schoolpoint.navigation.dto.UpdateNavigationModuleRequest;
import ru.ildar.schoolpoint.navigation.service.NavigationAdminService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/admin/navigation")
@PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).SETTINGS_EDIT)")
public class NavigationAdminController {

    private final NavigationAdminService adminService;

    public NavigationAdminController(NavigationAdminService adminService) {
        this.adminService = adminService;
    }

    // =========================================================================
    // Module endpoints
    // =========================================================================

    @GetMapping("/modules")
    public ResponseEntity<List<NavigationModuleAdminResponse>> getAllModules() {
        return ResponseEntity.ok(adminService.getAllModules());
    }

    @PostMapping("/modules")
    public ResponseEntity<NavigationModuleAdminResponse> createModule(
            @Valid @RequestBody CreateNavigationModuleRequest req,
            @AuthenticationPrincipal CurrentUser currentUser) {
        NavigationModuleAdminResponse response = adminService.createModule(req, currentUser.userId());
        return ResponseEntity.created(
                ServletUriComponentsBuilder.fromCurrentRequest()
                        .path("/{id}")
                        .buildAndExpand(response.id())
                        .toUri()
        ).body(response);
    }

    @PutMapping("/modules/{id}")
    public ResponseEntity<NavigationModuleAdminResponse> updateModule(
            @PathVariable Long id,
            @Valid @RequestBody UpdateNavigationModuleRequest req,
            @AuthenticationPrincipal CurrentUser currentUser) {
        return ResponseEntity.ok(adminService.updateModule(id, req, currentUser.userId()));
    }

    @DeleteMapping("/modules/{id}")
    public ResponseEntity<Void> deleteModule(@PathVariable Long id) {
        adminService.deleteModule(id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/modules/{id}/activate")
    public ResponseEntity<Void> activateModule(@PathVariable Long id) {
        adminService.activateModule(id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/modules/{id}/deactivate")
    public ResponseEntity<Void> deactivateModule(@PathVariable Long id) {
        adminService.deactivateModule(id);
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/modules/{id}/reorder")
    public ResponseEntity<Void> reorderModule(
            @PathVariable Long id,
            @RequestParam int sortOrder) {
        adminService.reorderModule(id, sortOrder);
        return ResponseEntity.noContent().build();
    }

    // =========================================================================
    // Item endpoints
    // =========================================================================

    @GetMapping
    public ResponseEntity<List<NavigationItemAdminResponse>> getAll() {
        return ResponseEntity.ok(adminService.getAll());
    }

    @PostMapping
    public ResponseEntity<NavigationItemAdminResponse> create(
            @Valid @RequestBody CreateNavigationItemRequest req,
            @AuthenticationPrincipal CurrentUser currentUser) {
        NavigationItemAdminResponse response = adminService.create(req, currentUser.userId());
        return ResponseEntity.created(
                ServletUriComponentsBuilder.fromCurrentRequest()
                        .path("/{id}")
                        .buildAndExpand(response.id())
                        .toUri()
        ).body(response);
    }

    @PutMapping("/{id}")
    public ResponseEntity<NavigationItemAdminResponse> update(
            @PathVariable Long id,
            @Valid @RequestBody UpdateNavigationItemRequest req,
            @AuthenticationPrincipal CurrentUser currentUser) {
        return ResponseEntity.ok(adminService.update(id, req, currentUser.userId()));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> softDelete(
            @PathVariable Long id,
            @AuthenticationPrincipal CurrentUser currentUser) {
        adminService.softDelete(id, currentUser.userId());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/restore")
    public ResponseEntity<Void> restore(
            @PathVariable Long id,
            @AuthenticationPrincipal CurrentUser currentUser) {
        adminService.restore(id, currentUser.userId());
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/{id}/move")
    public ResponseEntity<Void> move(
            @PathVariable Long id,
            @Valid @RequestBody MoveNavigationItemRequest req,
            @AuthenticationPrincipal CurrentUser currentUser) {
        adminService.move(id, req, currentUser.userId());
        return ResponseEntity.noContent().build();
    }
}
