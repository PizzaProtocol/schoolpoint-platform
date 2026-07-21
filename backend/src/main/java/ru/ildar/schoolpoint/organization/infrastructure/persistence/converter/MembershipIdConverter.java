package ru.ildar.schoolpoint.organization.infrastructure.persistence.converter;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;
import ru.ildar.schoolpoint.organization.domain.identifier.MembershipId;

import java.util.UUID;

/**
 * JPA AttributeConverter for MembershipId.
 * 
 * <p>CRITICAL: This is an infrastructure component for persistence mapping.
 * Domain layer remains pure - no JPA annotations in domain identifiers.
 * 
 * <p>Responsibilities:
 * - Convert MembershipId to UUID for database storage
 * - Convert UUID to MembershipId for domain reconstruction
 * - Isolate persistence concerns from domain
 */
@Converter(autoApply = true)
public class MembershipIdConverter implements AttributeConverter<MembershipId, UUID> {

    @Override
    public UUID convertToDatabaseColumn(MembershipId attribute) {
        if (attribute == null) {
            return null;
        }
        return attribute.value();
    }

    @Override
    public MembershipId convertToEntityAttribute(UUID dbData) {
        if (dbData == null) {
            return null;
        }
        return MembershipId.of(dbData);
    }
}
