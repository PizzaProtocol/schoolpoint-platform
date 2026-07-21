package ru.ildar.schoolpoint.i18n.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.authorization.security.entity.PermissionEntity;
import ru.ildar.schoolpoint.authorization.security.entity.RoleEntity;
import ru.ildar.schoolpoint.authorization.security.model.PermissionCategory;
import ru.ildar.schoolpoint.authorization.security.repository.PermissionRepository;
import ru.ildar.schoolpoint.authorization.security.repository.RoleRepository;
import ru.ildar.schoolpoint.i18n.entity.I18nTranslationEntity;
import ru.ildar.schoolpoint.i18n.repository.I18nTranslationRepository;
import ru.ildar.schoolpoint.preference.enumeration.Language;
import ru.ildar.schoolpoint.user.entity.UserStatus;

import java.util.*;
import java.util.stream.Collectors;

/**
 * Translation audit runner — activated via {@code --audit-translations} CLI flag
 * or {@code -Dspring.profiles.active=audit-translations}.
 *
 * <p>Compares expected translation keys (derived from permissions, roles, categories)
 * against actual translations in the database and prints a report.
 */
@Component
public class TranslationAuditRunner implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(TranslationAuditRunner.class);

    private static final int MAX_UNUSED_KEYS_TO_PRINT = 20;

    private final PermissionRepository permissionRepository;
    private final RoleRepository roleRepository;
    private final TranslationService translationService;
    private final I18nTranslationRepository translationRepository;
    private final ReadableLabelGenerator labelGenerator;

    public TranslationAuditRunner(PermissionRepository permissionRepository,
                                    RoleRepository roleRepository,
                                    TranslationService translationService,
                                    I18nTranslationRepository translationRepository,
                                    ReadableLabelGenerator labelGenerator) {
        this.permissionRepository = permissionRepository;
        this.roleRepository = roleRepository;
        this.translationService = translationService;
        this.translationRepository = translationRepository;
        this.labelGenerator = labelGenerator;
    }

    @Override
    public void run(String... args) {
        boolean runAudit = args != null && Arrays.stream(args).anyMatch(a -> "audit-translations".equals(a));
        if (!runAudit) {
            return;
        }

        log.info("============================================================");
        log.info("  TRANSLATION AUDIT STARTED");
        log.info("============================================================");

        Set<String> expectedKeys = collectExpectedKeys();
        Map<String, Set<String>> actualKeysByLang = collectActualKeys();

        reportMissingTranslations(expectedKeys, actualKeysByLang);
        reportUnusedTranslations(expectedKeys, actualKeysByLang);
        reportEmptyValues();
        reportCategoryTranslations();
        reportUserStatusTranslations();

        log.info("============================================================");
        log.info("  TRANSLATION AUDIT COMPLETED");
        log.info("============================================================");
    }

    private Set<String> collectExpectedKeys() {
        Set<String> keys = new HashSet<>();

        // Permission keys — permissions no longer use i18n keys;
        // display text is stored directly in the entity.

        // Role keys
        List<RoleEntity> roles = roleRepository.findAllByOrderByPriorityDesc();
        for (RoleEntity r : roles) {
            keys.add(r.getNameKey());
            keys.add(r.getDescriptionKey());
        }

        // Category keys
        for (PermissionCategory category : PermissionCategory.values()) {
            keys.add(category.getTranslationKey());
        }

        // UserStatus keys
        for (UserStatus status : UserStatus.values()) {
            keys.add(status.getTranslationKey());
        }

        return keys;
    }

    private Map<String, Set<String>> collectActualKeys() {
        Map<String, Set<String>> result = new HashMap<>();
        for (Language lang : Language.values()) {
            String langCode = lang.name();
            List<String> keys = translationRepository.findAllKeysByLanguage(langCode);
            result.put(langCode, new HashSet<>(keys));
        }
        return result;
    }

    private void reportMissingTranslations(Set<String> expectedKeys, Map<String, Set<String>> actualKeysByLang) {
        log.info("");
        log.info("--- MISSING TRANSLATIONS ---");

        String defaultLang = Language.EN.name();

        for (Map.Entry<String, Set<String>> entry : actualKeysByLang.entrySet()) {
            String lang = entry.getKey();
            if (lang.equals(defaultLang)) continue;

            Set<String> langKeys = entry.getValue();
            List<String> missing = expectedKeys.stream()
                    .filter(k -> !langKeys.contains(k))
                    .sorted()
                    .toList();

            if (!missing.isEmpty()) {
                log.info("  [{}] {} missing translations:", lang, missing.size());
                for (String key : missing) {
                    log.info("    - {}", key);
                }
            } else {
                log.info("  [{}] All {} expected keys present", lang, expectedKeys.size());
            }
        }
    }

    private void reportUnusedTranslations(Set<String> expectedKeys, Map<String, Set<String>> actualKeysByLang) {
        log.info("");
        log.info("--- POTENTIALLY UNUSED TRANSLATIONS ---");

        for (Map.Entry<String, Set<String>> entry : actualKeysByLang.entrySet()) {
            String lang = entry.getKey();
            Set<String> langKeys = entry.getValue();

            List<String> unused = langKeys.stream()
                    .filter(k -> !expectedKeys.contains(k))
                    .filter(k -> !k.startsWith("common.") && !k.startsWith("validation.") && !k.startsWith("menu.") && !k.startsWith("page."))
                    .sorted()
                    .toList();

            if (!unused.isEmpty()) {
                log.info("  [{}] {} keys not in expected set:", lang, unused.size());
                int limit = Math.min(MAX_UNUSED_KEYS_TO_PRINT, unused.size());
                for (String key : unused.subList(0, limit)) {
                    log.info("    - {}", key);
                }
                if (unused.size() > MAX_UNUSED_KEYS_TO_PRINT) {
                    log.info("    ... and {} more", unused.size() - MAX_UNUSED_KEYS_TO_PRINT);
                }
            }
        }
    }

    private void reportEmptyValues() {
        log.info("");
        log.info("--- EMPTY TRANSLATION VALUES ---");

        List<I18nTranslationEntity> all = translationRepository.findAll();
        List<String> empty = all.stream()
                .filter(t -> t.getValue() == null || t.getValue().isBlank())
                .map(t -> "key='%s' lang='%s'".formatted(t.getTranslationKey(), t.getLanguage()))
                .toList();

        if (empty.isEmpty()) {
            log.info("  No empty translation values found");
        } else {
            log.info("  Found {} empty values:", empty.size());
            empty.forEach(e -> log.info("    - {}", e));
        }
    }

    private void reportCategoryTranslations() {
        String[] keys = Arrays.stream(PermissionCategory.values())
                .map(PermissionCategory::getTranslationKey)
                .toArray(String[]::new);
        reportTranslationSection("--- PERMISSION CATEGORY TRANSLATIONS ---", keys);
    }

    private void reportUserStatusTranslations() {
        String[] keys = Arrays.stream(UserStatus.values())
                .map(UserStatus::getTranslationKey)
                .toArray(String[]::new);
        reportTranslationSection("--- USER STATUS TRANSLATIONS ---", keys);
    }

    private void reportTranslationSection(String sectionTitle, String... translationKeys) {
        log.info("");
        log.info(sectionTitle);

        for (String key : translationKeys) {
            String ruValue = translationService.translate(key, Language.RU);
            String enValue = translationService.translate(key, Language.EN);

            String readableLabel = labelGenerator.toReadableLabel(key);
            boolean ruMissing = ruValue.equals(readableLabel);
            boolean enMissing = enValue.equals(readableLabel);

            String status = (ruMissing || enMissing) ? "[MISSING]" : "[OK]";
            log.info("  {} {} -> EN: \"{}\", RU: \"{}\"", status, key, enValue, ruValue);
        }
    }
}
