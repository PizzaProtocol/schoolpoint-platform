package ru.ildar.schoolpoint.i18n.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.i18n.service.CacheAdministrationService;

/**
 * REST controller for cache administration operations.
 *
 * <p>Separated from {@link TranslationAdminController} to maintain a clean
 * separation of concerns — cache management is infrastructure, not business logic.
 */
@RestController
@RequestMapping("/api/v1/cache")
public class CacheController {

    private final CacheAdministrationService cacheAdministrationService;

    public CacheController(CacheAdministrationService cacheAdministrationService) {
        this.cacheAdministrationService = cacheAdministrationService;
    }

    @PostMapping("/rebuild")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).SETTINGS_EDIT)")
    public ResponseEntity<Void> rebuildCache() {
        cacheAdministrationService.rebuildCache();
        return ResponseEntity.ok().build();
    }
}