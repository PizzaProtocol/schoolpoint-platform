package ru.ildar.schoolpoint.school;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

/**
 * Repository for {@link SchoolEntity}.
 *
 * <p>Schools belong to an Organization, which in turn belongs to a Tenant.
 * Repository methods navigate through these associations without exposing
 * a direct School → Tenant relationship.
 */
@Repository
public interface SchoolRepository extends JpaRepository<SchoolEntity, Long> {

    List<SchoolEntity> findByOrganizationId(UUID organizationId);

    List<SchoolEntity> findByOrganizationTenantId(Long tenantId);
}
