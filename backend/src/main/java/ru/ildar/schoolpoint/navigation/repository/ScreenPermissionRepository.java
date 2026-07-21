package ru.ildar.schoolpoint.navigation.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import ru.ildar.schoolpoint.navigation.entity.ScreenPermissionEntity;

import java.util.List;
import java.util.Set;

public interface ScreenPermissionRepository extends JpaRepository<ScreenPermissionEntity, Long> {

    /**
     * Returns all screen → permission code mappings.
     * <p>Results are ordered by screen code then permission code for deterministic iteration.
     */
    @Query("""
            SELECT new ru.ildar.schoolpoint.navigation.repository.ScreenPermissionMapping(
                sp.screen.code, sp.permission.code)
            FROM ScreenPermissionEntity sp
            ORDER BY sp.screen.code, sp.permission.code
            """)
    List<ScreenPermissionMapping> findAllScreenPermissionMappings();

    /**
     * Returns IDs of all screens that have at least one assigned permission.
     *
     * <p>Used by integrity validation to verify every NavigationItem with a Screen
     * has at least one permission mapping. The permission may be VIEW, MANAGE,
     * CREATE, EDIT, DELETE, or any other action — the validation only checks
     * that at least one permission exists.
     */
    @Query("SELECT DISTINCT sp.screen.id FROM ScreenPermissionEntity sp")
    Set<Long> findAllScreenIdsWithAnyPermission();
}
