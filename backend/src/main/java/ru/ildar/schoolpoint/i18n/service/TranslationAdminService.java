package ru.ildar.schoolpoint.i18n.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.common.exception.ConflictException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.i18n.dto.*;
import ru.ildar.schoolpoint.i18n.entity.I18nTranslationEntity;
import ru.ildar.schoolpoint.i18n.event.TranslationChangedEvent;
import ru.ildar.schoolpoint.i18n.mapper.TranslationResponseMapper;
import ru.ildar.schoolpoint.i18n.repository.I18nTranslationRepository;

import java.util.*;
import java.util.stream.Collectors;

@Service
public class TranslationAdminService {

    private static final Logger log = LoggerFactory.getLogger(TranslationAdminService.class);

    private final I18nTranslationRepository repository;
    private final TranslationResponseMapper translationResponseMapper;
    private final LanguageSupportService languageSupportService;
    private final ApplicationEventPublisher eventPublisher;
    private final Audit audit;

    public TranslationAdminService(I18nTranslationRepository repository,
                                    TranslationResponseMapper translationResponseMapper,
                                    LanguageSupportService languageSupportService,
                                    ApplicationEventPublisher eventPublisher,
                                    Audit audit) {
        this.repository = repository;
        this.translationResponseMapper = translationResponseMapper;
        this.languageSupportService = languageSupportService;
        this.eventPublisher = eventPublisher;
        this.audit = audit;
    }

    public List<TranslationResponse> search(String key, String language, String query) {
        String lang = languageSupportService.resolveLanguage(language).code();

        if (key != null && !key.isBlank()) {
            return repository.findByTranslationKeyAndLanguage(key, lang)
                    .map(translationResponseMapper::toResponse)
                    .map(List::of)
                    .orElseGet(List::of);
        }

        if (query != null && !query.isBlank()) {
            return repository.searchByKeyOrValue(lang, query.trim()).stream()
                    .map(translationResponseMapper::toResponse)
                    .toList();
        }

        return repository.findByLanguage(lang).stream()
                .map(translationResponseMapper::toResponse)
                .toList();
    }

    public TranslationResponse getByKey(String key, String language) {
        String lang = languageSupportService.resolveLanguage(language).code();
        return translationResponseMapper.toResponse(getRequiredTranslation(key, lang));
    }

    @Transactional
    public TranslationResponse create(TranslationRequest request, Long userId) {
        String lang = languageSupportService.resolveLanguage(request.language()).code();

        if (repository.existsByTranslationKeyAndLanguage(request.translationKey(), lang)) {
            throw new ConflictException("Translation already exists: " + request.translationKey() + " [" + lang + "]");
        }

        I18nTranslationEntity entity = new I18nTranslationEntity();
        entity.setTranslationKey(request.translationKey());
        entity.setLanguage(lang);
        entity.setValue(request.value());
        entity.setCreatedBy(userId);
        entity.setUpdatedBy(userId);

        entity = repository.save(entity);
        eventPublisher.publishEvent(new TranslationChangedEvent(entity.getTranslationKey()));
        audit.record()
            .custom(AuditEventType.SYSTEM_SETTING_UPDATED, "TRANSLATION", entity.getTranslationKey(), entity.getTranslationKey(),
                    ContentDetails.created("TRANSLATION", entity.getTranslationKey(), entity.getTranslationKey()))
            .by(userId, null, null, null)
            .commit();
        return translationResponseMapper.toResponse(entity);
    }

    @Transactional
    public TranslationResponse update(String key, String language, TranslationUpdateRequest request, Long userId) {
        String lang = languageSupportService.resolveLanguage(language).code();
        I18nTranslationEntity entity = getRequiredTranslation(key, lang);

        entity.setValue(request.value());
        entity.setUpdatedBy(userId);

        entity = repository.save(entity);
        eventPublisher.publishEvent(new TranslationChangedEvent(entity.getTranslationKey()));
        audit.record()
            .custom(AuditEventType.SYSTEM_SETTING_UPDATED, "TRANSLATION", key, key,
                    ContentDetails.updated("TRANSLATION", key, key))
            .by(userId, null, null, null)
            .commit();
        return translationResponseMapper.toResponse(entity);
    }

    @Transactional
    public void delete(String key, String language) {
        String lang = languageSupportService.resolveLanguage(language).code();
        I18nTranslationEntity entity = getRequiredTranslation(key, lang);
        repository.delete(entity);
        eventPublisher.publishEvent(new TranslationChangedEvent(key));
        audit.record()
            .custom(AuditEventType.SYSTEM_SETTING_UPDATED, "TRANSLATION", key, key,
                    ContentDetails.deleted("TRANSLATION", key, key))
            .commit();
    }

    @Transactional
    public void deleteByKey(String key) {
        int deleted = repository.deleteAllByTranslationKeyBulk(key);
        if (deleted > 0) {
            eventPublisher.publishEvent(new TranslationChangedEvent(key));
            audit.record()
                .custom(AuditEventType.SYSTEM_SETTING_UPDATED, "TRANSLATION", key, key,
                        ContentDetails.deleted("TRANSLATION", key, key))
                .commit();
        } else {
            log.debug("Translation key '{}' not found. Cache invalidation skipped.", key);
        }
    }

    public List<MissingTranslationResponse> getMissingTranslations(String language) {
        String lang = languageSupportService.resolveLanguage(language).code();
        String defaultLang = languageSupportService.defaultLanguageCode();

        List<String> defaultKeys = repository.findAllKeysByLanguage(defaultLang);
        Set<String> targetKeys = new HashSet<>(repository.findAllKeysByLanguage(lang));

        List<String> missingKeys = defaultKeys.stream()
                .filter(k -> !targetKeys.contains(k))
                .toList();

        if (missingKeys.isEmpty()) {
            return List.of();
        }

        Map<String, String> defaultValues = repository
                .findByTranslationKeyInAndLanguage(missingKeys, defaultLang).stream()
                .collect(Collectors.toMap(
                        I18nTranslationEntity::getTranslationKey,
                        I18nTranslationEntity::getValue));

        return missingKeys.stream()
                .map(k -> new MissingTranslationResponse(k, defaultValues.getOrDefault(k, k)))
                .toList();
    }

    public List<LanguageInfoResponse> getSupportedLanguages() {
        return languageSupportService.getSupportedLanguages();
    }

    private I18nTranslationEntity getRequiredTranslation(String key, String language) {
        return repository.findByTranslationKeyAndLanguage(key, language)
                .orElseThrow(() -> new NotFoundException("Translation not found: " + key + " [" + language + "]"));
    }
}
