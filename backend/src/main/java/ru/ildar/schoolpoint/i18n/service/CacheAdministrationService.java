package ru.ildar.schoolpoint.i18n.service;

import org.springframework.stereotype.Service;

/**
 * Administrative service for cache management operations.
 *
 * <p>This is the only entry point for cache-level operations like full rebuild.
 * It encapsulates the dependency on {@link TranslationService} so that other
 * services (e.g. {@link TranslationAdminService}) do not need to know the
 * internal caching implementation.
 */
@Service
public class CacheAdministrationService {

    private final TranslationService translationService;

    public CacheAdministrationService(TranslationService translationService) {
        this.translationService = translationService;
    }

    /**
     * Triggers a full rebuild of the translation cache.
     * All cached entries are invalidated and will be lazily reloaded
     * on the next request.
     */
    public void rebuildCache() {
        translationService.rebuildCache();
    }
}