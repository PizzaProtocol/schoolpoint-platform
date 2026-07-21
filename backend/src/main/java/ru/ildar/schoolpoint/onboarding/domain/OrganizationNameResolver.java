package ru.ildar.schoolpoint.onboarding.domain;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.organization.domain.repository.OrganizationRepository;

import java.util.UUID;

@Component
public class OrganizationNameResolver {

    private final OrganizationRepository organizationRepository;

    public OrganizationNameResolver(OrganizationRepository organizationRepository) {
        this.organizationRepository = organizationRepository;
    }

    public String resolveName(Long organizationId) {
        if (organizationId == null) return "Unknown Organization";

        UUID uuid = longToUuid(organizationId);
        return organizationRepository.findById(uuid)
            .map(org -> org.getName())
            .orElseGet(() -> "Organization " + organizationId);
    }

    private static UUID longToUuid(Long value) {
        return new UUID(0L, value);
    }
}