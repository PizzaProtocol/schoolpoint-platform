package ru.ildar.schoolpoint.organization.infrastructure.persistence.converter;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;
import ru.ildar.schoolpoint.organization.domain.identifier.UserId;

import java.util.Objects;

/**
 * JPA AttributeConverter for UserId.
 * 
 * <p>CRITICAL: This is an infrastructure component for persistence mapping.
 * Domain layer remains pure - no JPA annotations in domain identifiers.
 */
@Converter(autoApply = true)
public class UserIdConverter implements AttributeConverter<UserId, Long> {

    @Override
    public Long convertToDatabaseColumn(UserId attribute) {
        return Objects.isNull(attribute) ? null : attribute.value();
    }

    @Override
    public UserId convertToEntityAttribute(Long dbData) {
        return Objects.isNull(dbData) ? null : UserId.of(dbData);
    }
}
