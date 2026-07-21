package ru.ildar.schoolpoint.organization.infrastructure.persistence.jpa;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import ru.ildar.schoolpoint.organization.domain.model.Organization;

import java.util.Optional;
import java.util.UUID;

/**
 * JPA repository for Organization aggregate.
 * 
 * <p>CRITICAL: This is an INFRASTRUCTURE component, NOT a domain component.
 * Spring Data dependencies are isolated to infrastructure layer.
 */
public interface JpaOrganizationRepository extends JpaRepository<Organization, UUID> {

    /**
     * Find default organization.
     */
    @Query("SELECT o FROM Organization o WHERE o.isDefault = true")
    Optional<Organization> findDefault();

    /**
     * Check if default organization exists.
     */
    @Query("SELECT CASE WHEN COUNT(o) > 0 THEN true ELSE false END FROM Organization o WHERE o.isDefault = true")
    boolean existsDefault();
}
