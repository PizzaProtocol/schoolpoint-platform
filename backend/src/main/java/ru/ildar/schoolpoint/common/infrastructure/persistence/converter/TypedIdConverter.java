package ru.ildar.schoolpoint.common.infrastructure.persistence.converter;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;
import ru.ildar.schoolpoint.common.identity.TypedId;

import java.util.UUID;

/**
 * JPA AttributeConverter for TypedId value objects.
 * 
 * <p>CRITICAL: This is an infrastructure component for persistence mapping.
 * Domain layer remains pure - no JPA annotations in domain identifiers.
 * 
 * <p>Responsibilities:
 * - Convert TypedId to UUID for database storage
 * - Convert UUID to TypedId for domain reconstruction
 * - Isolate persistence concerns from domain
 * 
 * <p>Design principles:
 * - Generic converter for all TypedId subclasses
 * - No domain pollution
 * - Infrastructure-only concern
 * 
 * <p>Usage:
 * - Annotate entity fields with @Convert(converter = TypedIdConverter.class)
 * - JPA will automatically convert between TypedId and UUID
 * 
 * <p>Note: This is a generic converter. However, JPA requires specific converters
 * for each type. In practice, you'll need specific converters for each identifier type
 * or use a custom mapping strategy.
 */
@Converter(autoApply = false)
public class TypedIdConverter implements AttributeConverter<TypedId<?>, UUID> {

    @Override
    public UUID convertToDatabaseColumn(TypedId<?> attribute) {
        if (attribute == null) {
            return null;
        }
        return attribute.value();
    }

    @Override
    @SuppressWarnings("unchecked")
    public TypedId<?> convertToEntityAttribute(UUID dbData) {
        if (dbData == null) {
            return null;
        }
        // Note: This generic converter cannot reconstruct the specific type
        // In practice, use specific converters for each identifier type
        // See MembershipIdConverter, UserIdConverter, OrganizationIdConverter
        throw new UnsupportedOperationException(
            "Generic TypedIdConverter cannot reconstruct specific type. " +
            "Use specific converter for each identifier type."
        );
    }
}
