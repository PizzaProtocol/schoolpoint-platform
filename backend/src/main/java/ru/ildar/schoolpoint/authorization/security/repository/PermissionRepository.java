package ru.ildar.schoolpoint.authorization.security.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import ru.ildar.schoolpoint.authorization.security.entity.PermissionEntity;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;

public interface PermissionRepository extends JpaRepository<PermissionEntity, Long> {

    List<PermissionEntity> findByActiveTrue();

    Optional<PermissionEntity> findByCode(String code);

    List<PermissionEntity> findByCodeIn(Set<String> codes);

    /**
     * Returns the maximum {@code updated_at} of all active permissions.
     * Used to derive the permission catalog version.
     *
     * <p>Single source of truth: the {@code permissions} table.
     * Returns empty when the table has no active rows.
     */
    @Query("select max(p.updatedAt) from PermissionEntity p where p.active = true")
    Optional<Instant> findMaxUpdatedAtOfActive();

    /**
     * Returns the codes of all active permissions without loading the
     * full entity. Single SQL query, no entity materialisation.
     */
    @Query("select p.code from PermissionEntity p where p.active = true")
    List<String> findAllActiveCodes();
}
