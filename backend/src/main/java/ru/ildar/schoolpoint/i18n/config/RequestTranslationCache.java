package ru.ildar.schoolpoint.i18n.config;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.i18n.service.TranslationCacheKey;

import java.util.HashMap;
import java.util.Map;

/**
 * Request-scoped translation cache.
 *
 * <p>Stores translations resolved during a single HTTP request so that the
 * same key is never fetched more than once from the application-level cache
 * or the database.
 *
 * <p>Internally uses a {@link ThreadLocal} backed by a {@link HashMap}, which
 * makes this cache thread-safe and request-scoped by nature — each thread
 * (i.e. each request) sees its own independent map.
 *
 * <p><b>IMPORTANT:</b> The cache must be cleared after each request to prevent
 * memory leaks and stale data across requests. This is done by
 * {@link TranslationRequestFilterConfig} which calls {@link #clear()} in a
 * {@code finally} block after the filter chain completes.
 */
@Component
public class RequestTranslationCache {

    private final ThreadLocal<Map<TranslationCacheKey, String>> cache = ThreadLocal.withInitial(HashMap::new);

    public String get(TranslationCacheKey key) {
        return cache.get().get(key);
    }

    public void put(TranslationCacheKey key, String value) {
        cache.get().put(key, value);
    }

    public void putIfAbsent(TranslationCacheKey key, String value) {
        cache.get().putIfAbsent(key, value);
    }

    /**
     * Clears the cache for the current request.
     * Must be called in a {@code finally} block after request processing.
     */
    public void clear() {
        cache.remove();
    }
}