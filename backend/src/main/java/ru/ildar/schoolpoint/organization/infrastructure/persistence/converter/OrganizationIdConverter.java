package ru.ildar.schoolpoint.organization.infrastructure.persistence.converter;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;
import ru.ildar.schoolpoint.organization.domain.identifier.OrganizationId;

import java.util.UUID;

/**
 * JPA AttributeConverter for OrganizationId.
 * 
 * <p>CRITICAL: This is an infrastructure component for persistence mapping.
 * Domain layer remains pure - no JPA annotations in domain identifiers.
 */
@Converter(autoApply = true)
public class OrganizationIdConverter implements AttributeConverter<OrganizationId, UUID> {

    @Override
    public UUID convertToDatabaseColumn(OrganizationId attribute) {
        if (attribute == null) {
            return null;
        }
        return attribute.value();
    }

    @Override
    public OrganizationId convertToEntityAttribute(UUID dbData) {
        if (dbData == null) {
            return null;
        }
        return OrganizationId.of(dbData);
    }
}
