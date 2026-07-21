package ru.ildar.schoolpoint.organization.infrastructure.persistence.adapter;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.organization.domain.identifier.OrganizationId;
import ru.ildar.schoolpoint.organization.domain.model.Organization;
import ru.ildar.schoolpoint.organization.domain.repository.OrganizationRepository;
import ru.ildar.schoolpoint.organization.infrastructure.persistence.jpa.JpaOrganizationRepository;

import java.util.Optional;
import java.util.UUID;

/**
 * Adapter implementation for Organization repository.
 * 
 * <p>CRITICAL: This is the bridge between domain repository interface and JPA implementation.
 * Domain layer remains pure - no Spring Data dependencies.
 */
@Repository
@RequiredArgsConstructor
public class OrganizationRepositoryAdapter implements OrganizationRepository {

    private final JpaOrganizationRepository jpaRepository;

    @Override
    @Transactional
    public Organization save(Organization organization) {
        return jpaRepository.save(organization);
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<Organization> findById(OrganizationId id) {
        if (id == null) {
            throw new IllegalArgumentException("OrganizationId cannot be null");
        }
        return jpaRepository.findById(id.value());
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<Organization> findById(UUID id) {
        if (id == null) {
            throw new IllegalArgumentException("UUID cannot be null");
        }
        return jpaRepository.findById(id);
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<Organization> findDefault() {
        return jpaRepository.findDefault();
    }

    @Override
    @Transactional(readOnly = true)
    public boolean existsDefault() {
        return jpaRepository.existsDefault();
    }

    @Override
    @Transactional
    public void deleteById(OrganizationId id) {
        if (id == null) {
            throw new IllegalArgumentException("OrganizationId cannot be null");
        }
        jpaRepository.deleteById(id.value());
    }

    @Override
    @Transactional
    public void delete(Organization organization) {
        jpaRepository.delete(organization);
    }

    @Override
    @Transactional(readOnly = true)
    public long count() {
        return jpaRepository.count();
    }
}
