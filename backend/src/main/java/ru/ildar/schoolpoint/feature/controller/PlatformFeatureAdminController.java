package ru.ildar.schoolpoint.feature.controller;

import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import ru.ildar.schoolpoint.feature.dto.CreatePlatformFeatureRequest;
import ru.ildar.schoolpoint.feature.dto.PlatformFeatureAdminResponse;
import ru.ildar.schoolpoint.feature.dto.UpdatePlatformFeatureRequest;
import ru.ildar.schoolpoint.feature.service.PlatformFeatureAdminService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/admin/features")
@PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).SETTINGS_EDIT)")
public class PlatformFeatureAdminController {

    private final PlatformFeatureAdminService featureAdminService;

    public PlatformFeatureAdminController(PlatformFeatureAdminService featureAdminService) {
        this.featureAdminService = featureAdminService;
    }

    @GetMapping
    public ResponseEntity<List<PlatformFeatureAdminResponse>> getAll() {
        return ResponseEntity.ok(featureAdminService.getAll());
    }

    @GetMapping("/{id}")
    public ResponseEntity<PlatformFeatureAdminResponse> getById(@PathVariable Long id) {
        return ResponseEntity.ok(featureAdminService.getById(id));
    }

    @PostMapping
    public ResponseEntity<PlatformFeatureAdminResponse> create(
            @Valid @RequestBody CreatePlatformFeatureRequest req) {
        return ResponseEntity.ok(featureAdminService.create(req));
    }

    @PutMapping("/{id}")
    public ResponseEntity<PlatformFeatureAdminResponse> update(
            @PathVariable Long id,
            @Valid @RequestBody UpdatePlatformFeatureRequest req) {
        return ResponseEntity.ok(featureAdminService.update(id, req));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        featureAdminService.delete(id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/activate")
    public ResponseEntity<Void> activate(@PathVariable Long id) {
        featureAdminService.activate(id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/deactivate")
    public ResponseEntity<Void> deactivate(@PathVariable Long id) {
        featureAdminService.deactivate(id);
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/{id}/reorder")
    public ResponseEntity<Void> reorder(@PathVariable Long id, @RequestParam int displayOrder) {
        featureAdminService.reorder(id, displayOrder);
        return ResponseEntity.noContent().build();
    }
}
