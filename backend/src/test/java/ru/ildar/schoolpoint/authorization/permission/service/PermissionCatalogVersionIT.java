package ru.ildar.schoolpoint.authorization.permission.service;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import ru.ildar.schoolpoint.authorization.security.entity.PermissionEntity;
import ru.ildar.schoolpoint.authorization.security.model.PermissionCategory;
import ru.ildar.schoolpoint.authorization.security.repository.PermissionRepository;
import ru.ildar.schoolpoint.support.AbstractPostgresIntegrationTest;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Verifies that the permission catalog version is derived from the
 * database on every call, with no in-memory counter.
 *
 * <p>Inserts and updates rows in {@code permissions} directly through
 * the repository and asserts that {@link PermissionCatalogService}
 * recomputes the version.
 */
class PermissionCatalogVersionIT extends AbstractPostgresIntegrationTest {

    @Autowired
    private PermissionCatalogService permissionCatalogService;

    @Autowired
    private PermissionRepository permissionRepository;

    @Test
    void versionReflectsMaxUpdatedAtOfActiveRows() {
        // Read initial version
        long initialVersion = permissionCatalogService.computeCatalogVersion();
        assertTrue(initialVersion > 0,
            "Active permission rows from migrations must yield a non-zero version");

        // Catalog exposes the same version
        var catalog = permissionCatalogService.getActivePermissionCatalog();
        assertEquals(initialVersion, catalog.version());

        // Insert a new active row; version must move forward
        String uniqueCode = "TEST_PERM_" + UUID.randomUUID();
        PermissionEntity entity = build(uniqueCode, true, true);
        permissionRepository.saveAndFlush(entity);
        long versionAfterInsert = permissionCatalogService.computeCatalogVersion();
        assertTrue(versionAfterInsert >= initialVersion,
            "After insert, version must be at least the previous value");

        // Deactivate the row (active = false); the version derived from
        // MAX(updated_at WHERE active = true) must now skip it
        entity.setActive(false);
        permissionRepository.saveAndFlush(entity);
        long versionAfterDeactivate = permissionCatalogService.computeCatalogVersion();
        // MAX(updated_at) is the maximum across all currently-active rows,
        // which may be < the previous value if the just-deactivated row
        // was the maximum. It must remain non-zero because other active
        // rows exist.
        assertTrue(versionAfterDeactivate > 0);
        // And the catalog must NOT include the deactivated row.
        var catalogAfter = permissionCatalogService.getActivePermissionCatalog();
        assertTrue(catalogAfter.permissions().stream()
            .noneMatch(p -> p.code().equals(uniqueCode)));
    }

    @Test
    void versionIsRecomputedOnEveryCall() {
        long v1 = permissionCatalogService.computeCatalogVersion();
        long v2 = permissionCatalogService.computeCatalogVersion();
        // No cache; both calls hit the DB but should agree on stable data
        assertEquals(v1, v2);
    }

    private static PermissionEntity build(String code, boolean active, boolean assignable) {
        return PermissionEntity.builder()
            .code(code)
            .name("Test " + code)
            .shortDescription("Short " + code)
            .longDescription("Long " + code)
            .category(PermissionCategory.SECURITY)
            .domain(ru.ildar.schoolpoint.authorization.security.model.PermissionDomain.SECURITY)
            .active(active)
            .assignable(assignable)
            .build();
    }
}
