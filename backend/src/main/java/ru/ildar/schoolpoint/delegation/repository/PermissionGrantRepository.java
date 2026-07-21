package ru.ildar.schoolpoint.delegation.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import ru.ildar.schoolpoint.delegation.entity.PermissionGrantEntity;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface PermissionGrantRepository extends JpaRepository<PermissionGrantEntity, Long> {

    /**
     * Returns active grants for a user, eagerly fetching the permission
     * to avoid N+1 when accessing grant.getPermission().getCode().
     */
    @Query("""
            select pg
            from PermissionGrantEntity pg
            join fetch pg.permission
            where pg.user.id = :userId
              and pg.active = true
              and pg.expiresAt > :now
            """)
    List<PermissionGrantEntity> findActiveGrantsByUserId(
            @Param("userId") Long userId,
            @Param("now") Instant now);

    /**
     * Loads a grant by ID with user and permission eagerly fetched.
     * Used by revokeGrant to avoid N+1 lazy-loading queries.
     */
    @Query("""
            select pg
            from PermissionGrantEntity pg
            join fetch pg.user
            join fetch pg.permission
            where pg.id = :id
            """)
    Optional<PermissionGrantEntity> findByIdWithUserAndPermission(@Param("id") Long id);

    /**
     * Returns a specific active grant for a user/permission pair.
     */
    @Query("""
            select pg
            from PermissionGrantEntity pg
            join fetch pg.permission
            where pg.user.id = :userId
              and pg.permission.id = :permissionId
              and pg.active = true
              and pg.expiresAt > :now
            """)
    Optional<PermissionGrantEntity> findActiveGrant(
            @Param("userId") Long userId,
            @Param("permissionId") Long permissionId,
            @Param("now") Instant now);

    @Query("""
            select count(pg) > 0
            from PermissionGrantEntity pg
            where pg.user.id = :userId
              and pg.permission.id = :permissionId
              and pg.active = true
              and pg.expiresAt > :now
            """)
    boolean hasActiveGrant(
            @Param("userId") Long userId,
            @Param("permissionId") Long permissionId,
            @Param("now") Instant now);

    @Query("""
            select pg.permission.code
            from PermissionGrantEntity pg
            where pg.user.id = :userId
              and pg.active = true
              and pg.expiresAt > :now
            """)
    List<String> findActiveGrantPermissionCodes(
            @Param("userId") Long userId,
            @Param("now") Instant now);

    /**
     * Returns expired active grants for cleanup. The service processes
     * each grant through the entity's revoke() method to maintain domain
     * invariants and produce proper audit events.
     */
    @Query("""
            select pg
            from PermissionGrantEntity pg
            join fetch pg.user
            join fetch pg.permission
            where pg.active = true
              and pg.expiresAt < :now
            """)
    List<PermissionGrantEntity> findExpiredGrants(@Param("now") Instant now);
}
