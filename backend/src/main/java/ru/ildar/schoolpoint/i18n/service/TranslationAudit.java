package ru.ildar.schoolpoint.i18n.service;

import jakarta.annotation.PostConstruct;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.authorization.security.entity.PermissionEntity;
import ru.ildar.schoolpoint.authorization.security.entity.RoleEntity;
import ru.ildar.schoolpoint.authorization.security.model.PermissionCategory;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.authorization.security.repository.PermissionRepository;
import ru.ildar.schoolpoint.authorization.security.repository.RoleRepository;
import ru.ildar.schoolpoint.i18n.entity.I18nTranslationEntity;
import ru.ildar.schoolpoint.i18n.repository.I18nTranslationRepository;
import ru.ildar.schoolpoint.preference.enumeration.Language;
import ru.ildar.schoolpoint.user.entity.UserStatus;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@Component
public class TranslationAudit {

    private static final Logger log = LoggerFactory.getLogger(TranslationAudit.class);

    private final PermissionRepository permissionRepository;
    private final RoleRepository roleRepository;
    private final I18nTranslationRepository translationRepository;

    private final List<String> errors = new ArrayList<>();

    public TranslationAudit(PermissionRepository permissionRepository,
                            RoleRepository roleRepository,
                            I18nTranslationRepository translationRepository) {
        this.permissionRepository = permissionRepository;
        this.roleRepository = roleRepository;
        this.translationRepository = translationRepository;
    }

    @PostConstruct
    public void audit() {
        errors.clear();
        log.info("============================================================");
        log.info("  TRANSLATION AUDIT STARTED");
        log.info("============================================================");

        auditPermissionCodes();
        auditRoleCodes();
        auditPermissionCategories();
        auditUserStatuses();
        auditDuplicateTranslationKeys();
        auditEmptyValues();
        auditMissingLanguages();
        auditOrphanedTranslationKeys();

        if (errors.isEmpty()) {
            log.info("  ✓ ALL CHECKS PASSED — no translation issues found");
        } else {
            log.warn("  ✗ TRANSLATION ISSUES FOUND ({}):", errors.size());
            for (String error : errors) {
                log.warn("    - {}", error);
            }
        }

        log.info("============================================================");
        log.info("  TRANSLATION AUDIT COMPLETED");
        log.info("============================================================");
    }

    private void auditPermissionCodes() {
        // Permissions no longer use i18n keys — display text is stored directly
        // in the entity (name, shortDescription, longDescription).
        // This method is intentionally left empty.
    }

    private void auditRoleCodes() {
        List<RoleEntity> roles = roleRepository.findAllByOrderByPriorityDesc();
        Set<String> existingKeys = getAllExistingTranslationKeys();

        for (RoleEntity r : roles) {
            if (r.getNameKey() == null || r.getNameKey().isBlank()) {
                errors.add("Role [%s] has empty name_key".formatted(r.getCode()));
            } else if (!existingKeys.contains(r.getNameKey())) {
                errors.add("Role [%s] name_key='%s' has no translation in any language"
                        .formatted(r.getCode(), r.getNameKey()));
            }

            if (r.getDescriptionKey() == null || r.getDescriptionKey().isBlank()) {
                errors.add("Role [%s] has empty description_key".formatted(r.getCode()));
            } else if (!existingKeys.contains(r.getDescriptionKey())) {
                errors.add("Role [%s] description_key='%s' has no translation in any language"
                        .formatted(r.getCode(), r.getDescriptionKey()));
            }
        }

        Set<RoleCode> dbRoleCodes = roles.stream().map(RoleEntity::getCode).collect(Collectors.toSet());
        for (RoleCode rc : RoleCode.values()) {
            if (!dbRoleCodes.contains(rc)) {
                errors.add("RoleCode [%s] exists in enum but has no corresponding DB record".formatted(rc.name()));
            }
        }
    }

    private void auditPermissionCategories() {
        Set<String> existingKeys = getAllExistingTranslationKeys();

        for (PermissionCategory category : PermissionCategory.values()) {
            String key = category.getTranslationKey();
            if (!existingKeys.contains(key)) {
                errors.add("PermissionCategory [%s] translation key='%s' has no translation in any language"
                        .formatted(category.name(), key));
            }
        }
    }

    private void auditUserStatuses() {
        Set<String> existingKeys = getAllExistingTranslationKeys();

        for (UserStatus status : UserStatus.values()) {
            String key = status.getTranslationKey();
            if (!existingKeys.contains(key)) {
                errors.add("UserStatus [%s] translation key='%s' has no translation in any language"
                        .formatted(status.name(), key));
            }
        }
    }

    private void auditDuplicateTranslationKeys() {
        List<I18nTranslationEntity> allTranslations = translationRepository.findAll();
        Set<String> uniqueKeys = new HashSet<>();
        List<String> duplicates = new ArrayList<>();

        for (I18nTranslationEntity t : allTranslations) {
            String composite = t.getTranslationKey() + ":" + t.getLanguage();
            if (!uniqueKeys.add(composite)) {
                duplicates.add(composite);
            }
        }

        if (!duplicates.isEmpty()) {
            errors.add("Duplicate translation keys found: " + duplicates);
        }
    }

    private void auditEmptyValues() {
        List<I18nTranslationEntity> allTranslations = translationRepository.findAll();

        for (I18nTranslationEntity t : allTranslations) {
            if (t.getValue() == null || t.getValue().isBlank()) {
                errors.add("Empty translation value for key='%s' language='%s'"
                        .formatted(t.getTranslationKey(), t.getLanguage()));
            }
        }
    }

    private void auditMissingLanguages() {
        List<I18nTranslationEntity> allTranslations = translationRepository.findAll();
        Set<String> keys = allTranslations.stream()
                .map(I18nTranslationEntity::getTranslationKey)
                .collect(Collectors.toSet());

        Set<String> supportedLanguages = Set.of(
                Language.EN.name(), Language.RU.name(), Language.DE.name(),
                Language.FR.name(), Language.ES.name(), Language.HE.name());

        for (String key : keys) {
            Set<String> presentLanguages = allTranslations.stream()
                    .filter(t -> t.getTranslationKey().equals(key))
                    .map(I18nTranslationEntity::getLanguage)
                    .collect(Collectors.toSet());

            for (String lang : supportedLanguages) {
                if (!presentLanguages.contains(lang)) {
                    errors.add("Key='%s' is missing translation for language '%s'"
                            .formatted(key, lang));
                }
            }
        }
    }

    private void auditOrphanedTranslationKeys() {
        Set<String> expectedKeys = collectExpectedKeys();
        Set<String> existingKeys = getAllExistingTranslationKeys();

        for (String key : existingKeys) {
            if (!expectedKeys.contains(key) && !key.startsWith("common.") && !key.startsWith("validation.")
                    && !key.startsWith("menu.") && !key.startsWith("page.")) {
                errors.add("Orphaned translation key '%s' exists in DB but is not referenced by any entity or enum"
                        .formatted(key));
            }
        }
    }

    private Set<String> collectExpectedKeys() {
        Set<String> keys = new HashSet<>();

        // Permissions no longer use i18n keys — display text is stored directly.

        List<RoleEntity> roles = roleRepository.findAllByOrderByPriorityDesc();
        for (RoleEntity r : roles) {
            if (r.getNameKey() != null) keys.add(r.getNameKey());
            if (r.getDescriptionKey() != null) keys.add(r.getDescriptionKey());
        }

        for (PermissionCategory category : PermissionCategory.values()) {
            keys.add(category.getTranslationKey());
        }

        for (UserStatus status : UserStatus.values()) {
            keys.add(status.getTranslationKey());
        }

        return keys;
    }

    private Set<String> getAllExistingTranslationKeys() {
        return translationRepository.findAll().stream()
                .map(I18nTranslationEntity::getTranslationKey)
                .collect(Collectors.toSet());
    }

    public List<String> getErrors() {
        return List.copyOf(errors);
    }

    public boolean hasErrors() {
        return !errors.isEmpty();
    }
}