package ru.ildar.schoolpoint.tenant;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

/**
 * Repository for managing associations between tenants
 * and supported education systems.
 *
 * <p>Business availability is determined exclusively by
 * {@link TenantEducationSystemStatus}.
 * Uniqueness of {@code (tenant_id, education_system_id)} is
 * enforced at the database level by the {@code uk_tenant_edu_system}
 * constraint — a tenant cannot be linked to the same education
 * system more than once, regardless of status.
 */
@Repository
public interface TenantEducationSystemRepository extends JpaRepository<TenantEducationSystemEntity, Long> {

    List<TenantEducationSystemEntity> findByTenantIdAndStatus(Long tenantId, TenantEducationSystemStatus status);

    Optional<TenantEducationSystemEntity> findByTenantIdAndEducationSystemId(Long tenantId, Long educationSystemId);

    /**
     * Find a specific tenant-education-system association and verify its status.
     * <p>This is the primary business lookup — it returns the link only when
     * it exists <em>and</em> is in the expected state (e.g. {@code ACTIVE}).
     *
     * @param tenantId          the tenant ID
     * @param educationSystemId the education system ID
     * @param status            the expected link status
     * @return the association if it exists and matches the status
     */
    Optional<TenantEducationSystemEntity> findByTenantIdAndEducationSystemIdAndStatus(
            Long tenantId, Long educationSystemId, TenantEducationSystemStatus status);

    boolean existsByTenantIdAndEducationSystemId(Long tenantId, Long educationSystemId);
}
