package ru.ildar.schoolpoint.i18n.mapper;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.i18n.dto.TranslationResponse;
import ru.ildar.schoolpoint.i18n.entity.I18nTranslationEntity;

import java.util.Objects;

@Component
public class TranslationResponseMapper {

    public TranslationResponse toResponse(I18nTranslationEntity entity) {
        Objects.requireNonNull(entity, "entity must not be null");
        return new TranslationResponse(
            entity.getId(),
            entity.getTranslationKey(),
            entity.getLanguage(),
            entity.getValue(),
            entity.getCreatedBy(),
            entity.getUpdatedBy(),
            entity.getCreatedAt(),
            entity.getUpdatedAt()
        );
    }
}