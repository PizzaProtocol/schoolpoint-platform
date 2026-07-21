package ru.ildar.schoolpoint.i18n.service;

import com.github.benmanes.caffeine.cache.Caffeine;
import com.github.benmanes.caffeine.cache.LoadingCache;
import jakarta.annotation.PostConstruct;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.i18n.config.RequestTranslationCache;
import ru.ildar.schoolpoint.i18n.entity.I18nTranslationEntity;
import ru.ildar.schoolpoint.i18n.repository.I18nTranslationRepository;
import ru.ildar.schoolpoint.preference.enumeration.Language;

import java.time.Duration;
import java.util.*;

@Service
public class TranslationService {

    private static final Logger log = LoggerFactory.getLogger(TranslationService.class);
    static final Language FALLBACK_LANGUAGE = Language.EN;

    private static final int CACHE_MAXIMUM_SIZE = 10_000;
    private static final Duration CACHE_EXPIRE_AFTER_WRITE = Duration.ofMinutes(30);

    private final I18nTranslationRepository repository;
    private final LanguageResolver languageResolver;
    private final MissingTranslationLogger missingTranslationLogger;
    private final RequestTranslationCache requestCache;
    private final ReadableLabelGenerator labelGenerator;
    private final LanguageSupportService languageSupportService;

    private LoadingCache<TranslationCacheKey, Optional<String>> cache;

    public TranslationService(I18nTranslationRepository repository,
                              LanguageResolver languageResolver,
                              MissingTranslationLogger missingTranslationLogger,
                              RequestTranslationCache requestCache,
                              ReadableLabelGenerator labelGenerator,
                              LanguageSupportService languageSupportService) {
        this.repository = repository;
        this.languageResolver = languageResolver;
        this.missingTranslationLogger = missingTranslationLogger;
        this.requestCache = requestCache;
        this.labelGenerator = labelGenerator;
        this.languageSupportService = languageSupportService;
    }

    @PostConstruct
    void initCache() {
        this.cache = Caffeine.newBuilder()
                .maximumSize(CACHE_MAXIMUM_SIZE)
                .expireAfterWrite(CACHE_EXPIRE_AFTER_WRITE)
                .build(this::loadFromDb);
    }

    // ------------------------------------------------------------------
    // Public API
    // ------------------------------------------------------------------

    public String translate(String translationKey) {
        Language language = languageResolver.resolve();
        return resolve(translationKey, language);
    }

    public String translate(String translationKey, Long userId) {
        Language language = languageResolver.resolve(userId);
        return resolve(translationKey, language);
    }

    public String translate(String translationKey, Language language) {
        return resolve(translationKey, language);
    }

    public Map<String, String> translate(Collection<String> translationKeys) {
        Language language = languageResolver.resolve();
        return resolveBatch(translationKeys, language);
    }

    public Map<String, String> translate(Collection<String> translationKeys, Long userId) {
        Language language = languageResolver.resolve(userId);
        return resolveBatch(translationKeys, language);
    }

    public Map<String, String> translate(Collection<String> translationKeys, Language language) {
        return resolveBatch(translationKeys, language);
    }

    public void rebuildCache() {
        cache.invalidateAll();
        log.info("Translation cache invalidated");
    }

    /**
     * Invalidates a single translation key for all supported languages in the cache.
     * Preferred over {@link #rebuildCache()} when only one key changes.
     *
     * <p>The list of languages comes from {@link LanguageSupportService#getSupportedLanguageCodes()}
     * which is the single source of truth for supported languages.
     */
    public void invalidateKey(String translationKey) {
        List<String> supportedLanguages = languageSupportService.getSupportedLanguageCodes();
        for (String languageCode : supportedLanguages) {
            cache.invalidate(TranslationCacheKey.of(translationKey, languageCode));
        }
        log.debug("Translation cache invalidated for key '{}' across {} supported languages",
                translationKey, supportedLanguages.size());
    }

    /**
     * Pre-warms the application-level cache with ALL translations from the database.
     *
     * <p><b>Limitations:</b>
     * <ul>
     *   <li>Loads every row from {@code i18n_translations} — on large datasets this
     *       may cause memory pressure and a slow initial startup.</li>
     *   <li>Entries are loaded per-language-per-key, so the full set can be large
     *       (keys × languages).</li>
     *   <li>Only beneficial when the system handles many languages and the Caffeine
     *       cache has enough capacity ({@value #CACHE_MAXIMUM_SIZE}) to hold the
     *       working set.</li>
     * </ul>
     *
     * <p><b>Why full warm-up was chosen:</b> SchoolPoint runs with a small, fixed
     * set of translation keys (~200 keys × 6 languages ≈ 1200 rows). The full
     * dataset fits easily within the 10 000-entry cache limit. Loading all rows
     * at startup is simpler than a lazy strategy and avoids any cold-start misses
     * during the first request.
     *
     * <p>TODO: On large datasets (hundreds of thousands of rows) the full table
     * scan performed by {@code findAll()} becomes expensive and the in-memory
     * footprint may exceed the Caffeine cache capacity ({@value #CACHE_MAXIMUM_SIZE}).
     * When the data volume grows significantly, replace this strategy with a
     * key-based selective warm-up or remove it entirely in favour of lazy loading
     * via the Caffeine {@code LoadingCache}.
     */
    @Transactional(readOnly = true)
    public void warmUpCache() {
        List<I18nTranslationEntity> all = repository.findAll();
        for (I18nTranslationEntity entity : all) {
            TranslationCacheKey key = TranslationCacheKey.of(entity.getTranslationKey(), entity.getLanguage());
            cache.put(key, Optional.of(entity.getValue()));
        }
        log.info("Translation cache warmed up with {} entries", all.size());
    }

    // ------------------------------------------------------------------
    // Single key resolution
    // ------------------------------------------------------------------

    private String resolve(String key, Language language) {
        TranslationCacheKey cacheKey = TranslationCacheKey.of(key, language);

        String fromRequestCache = requestCache.get(cacheKey);
        if (fromRequestCache != null) {
            return fromRequestCache;
        }

        String fromAppCache = lookupApplicationCache(cacheKey);
        if (fromAppCache != null) {
            requestCache.put(cacheKey, fromAppCache);
            return fromAppCache;
        }

        String fallbackValue = resolveWithFallback(key, language);
        requestCache.put(cacheKey, fallbackValue);
        return fallbackValue;
    }

    /**
     * Looks up a value from the Caffeine {@link LoadingCache}.
     *
     * <p>Uses {@link LoadingCache#get(Object)} which triggers the {@link #loadFromDb}
     * loader on a cache miss. This is appropriate for single-key lookups where
     * loading one row from the database is acceptable.
     */
    private String lookupApplicationCache(TranslationCacheKey key) {
        Optional<String> cached = cache.get(key);
        if (cached != null && cached.isPresent()) {
            return cached.get();
        }
        return null;
    }

    // ------------------------------------------------------------------
    // Unified fallback
    // ------------------------------------------------------------------

    /**
     * Resolves a translation using the fallback chain.
     *
     * <p>Strategy:
     * <ol>
     *   <li>If the requested language is not the fallback language — recursively
     *       resolve with the fallback language.</li>
     *   <li>If the requested language IS the fallback — log a missing translation
     *       warning and return a generated readable label.</li>
     * </ol>
     *
     * <p>This is the single place where the fallback strategy is defined.
     * All code paths ({@link #resolve(String, Language)},
     * {@link #resolveFromApplicationCache(Set, Language, Map)},
     * {@link #resolveBatchFallback(Set, Language, Map)}) delegate here.
     */
    private String resolveWithFallback(String key, Language language) {
        if (language != FALLBACK_LANGUAGE) {
            return resolve(key, FALLBACK_LANGUAGE);
        }
        missingTranslationLogger.warn(key, language.name());
        return labelGenerator.toReadableLabel(key);
    }

    // ------------------------------------------------------------------
    // Batch resolution
    // ------------------------------------------------------------------

    private Map<String, String> resolveBatch(Collection<String> keys, Language language) {
        if (keys.isEmpty()) return Collections.emptyMap();

        Set<String> unique = new HashSet<>(keys);
        Map<String, String> result = new HashMap<>();
        Set<String> misses = new HashSet<>();

        resolveFromRequestCache(unique, language, result, misses);
        resolveFromApplicationCache(misses, language, result);

        if (!misses.isEmpty()) {
            loadAndFallback(misses, language, result);
        }

        return result;
    }

    /**
     * Resolves keys from the request-level cache.
     * Keys not found are added to {@code misses}.
     */
    private void resolveFromRequestCache(Set<String> keys, Language language,
                                         Map<String, String> result, Set<String> misses) {
        for (String key : keys) {
            TranslationCacheKey cacheKey = TranslationCacheKey.of(key, language);
            String cached = requestCache.get(cacheKey);
            if (cached != null) {
                result.put(key, cached);
            } else {
                misses.add(key);
            }
        }
    }

    /**
     * Resolves keys from the application-level Caffeine cache.
     *
     * <p>Uses {@link LoadingCache#getIfPresent(Object)} instead of
     * {@link LoadingCache#get(Object)} to avoid triggering the individual DB
     * loader for each key. For batch resolution we want to load all misses in
     * a single database query via {@link #loadBatch(Set, Language)}.
     *
     * <p>Keys that are cached as {@link Optional#empty()} are treated as known
     * absent — they go through the fallback chain immediately.
     */
    private void resolveFromApplicationCache(Set<String> keys, Language language,
                                             Map<String, String> result) {
        Iterator<String> it = keys.iterator();
        while (it.hasNext()) {
            String key = it.next();
            TranslationCacheKey cacheKey = TranslationCacheKey.of(key, language);
            Optional<String> cached = cache.getIfPresent(cacheKey);
            if (cached == null) {
                continue;
            }
            if (cached.isPresent()) {
                result.put(key, cached.get());
            } else {
                result.put(key, resolveWithFallback(key, language));
            }
            requestCache.put(cacheKey, result.get(key));
            it.remove();
        }
    }

    /**
     * Batch-loads remaining misses from the database, then resolves any
     * still-missing keys through the fallback chain.
     */
    private void loadAndFallback(Set<String> misses, Language language,
                                 Map<String, String> result) {
        Map<String, String> loaded = loadBatch(misses, language);
        storeInRequestCache(loaded, language, result);

        misses.removeAll(loaded.keySet());

        if (!misses.isEmpty()) {
            resolveBatchFallback(misses, language, result);
        }
    }

    private void storeInRequestCache(Map<String, String> entries, Language language,
                                     Map<String, String> result) {
        for (Map.Entry<String, String> entry : entries.entrySet()) {
            TranslationCacheKey cacheKey = TranslationCacheKey.of(entry.getKey(), language);
            result.put(entry.getKey(), entry.getValue());
            requestCache.put(cacheKey, entry.getValue());
        }
    }

    private void resolveBatchFallback(Set<String> misses, Language language,
                                      Map<String, String> result) {
        for (String key : misses) {
            TranslationCacheKey cacheKey = TranslationCacheKey.of(key, language);
            String value = resolveWithFallback(key, language);
            result.putIfAbsent(key, value);
            requestCache.put(cacheKey, value);
        }
    }

    // ------------------------------------------------------------------
    // Database loading
    // ------------------------------------------------------------------

    /**
     * Loads a batch of keys from the database in a single query.
     * Found values are stored in the Caffeine cache; absent keys are
     * cached as {@link Optional#empty()} to avoid repeated DB lookups.
     */
    private Map<String, String> loadBatch(Set<String> keys, Language language) {
        List<I18nTranslationEntity> translations = repository.findByTranslationKeyInAndLanguage(
                List.copyOf(keys), language.name());

        Map<String, String> found = new HashMap<>();
        for (I18nTranslationEntity entity : translations) {
            TranslationCacheKey cacheKey = TranslationCacheKey.of(entity.getTranslationKey(), language);
            cache.put(cacheKey, Optional.of(entity.getValue()));
            found.put(entity.getTranslationKey(), entity.getValue());
        }

        Set<String> notFound = new HashSet<>(keys);
        notFound.removeAll(found.keySet());
        for (String key : notFound) {
            TranslationCacheKey cacheKey = TranslationCacheKey.of(key, language);
            cache.put(cacheKey, Optional.empty());
        }

        return found;
    }

    /**
     * Caffeine {@link LoadingCache} loader — called by {@code cache.get()}
     * on a single-key cache miss.
     */
    private Optional<String> loadFromDb(TranslationCacheKey cacheKey) {
        return repository.findByTranslationKeyAndLanguage(cacheKey.translationKey(), cacheKey.languageCode())
                .map(I18nTranslationEntity::getValue);
    }
}