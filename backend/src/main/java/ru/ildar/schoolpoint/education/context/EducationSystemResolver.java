package ru.ildar.schoolpoint.education.context;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.dictionary.educationsystem.entity.EducationSystemEntity;

import java.util.Locale;
import java.util.Optional;

/**
 * Centralised resolution strategy for education system lookup.
 *
 * <p>Priority order:
 * <ol>
 *   <li>{@link EducationContext} (from {@code X-Education-System} header)</li>
 *   <li>{@code educationSystemId} query / path parameter</li>
 *   <li>{@code educationSystemCode} query / path parameter</li>
 *   <li>Fallback — no system (returns empty)</li>
 * </ol>
 *
 * <p>Every service <strong>must</strong> use this resolver instead
 * of manually checking the context or hard-coding system lookups.
 * This keeps the resolution strategy in one place.
 *
 * <p>The resolver is completely HTTP-independent: the {@code educationSystemCode}
 * parameter is trimmed, checked for blank, and normalised via {@link Locale#ROOT}
 * before any database lookup.
 */
@Component
public class EducationSystemResolver {

    private final EducationContext context;
    private final EducationSystemLookupService lookupService;

    public EducationSystemResolver(EducationContext context,
                                    EducationSystemLookupService lookupService) {
        this.context = context;
        this.lookupService = lookupService;
    }

    /**
     * Resolve the education system using the standard priority chain.
     *
     * @param educationSystemId optional query param
     * @param educationSystemCode optional query param
     * @return resolved context data, or empty if no system was specified anywhere
     */
    public Optional<EducationContextData> resolve(Long educationSystemId, String educationSystemCode) {
        return resolveFromSources(educationSystemId, educationSystemCode);
    }

    /**
     * Like {@link #resolve(Long, String)} but throws when no system is found.
     *
     * @throws EducationSystemRequiredException when no system is resolved
     */
    public EducationContextData require(Long educationSystemId, String educationSystemCode) {
        return resolveFromSources(educationSystemId, educationSystemCode)
                .orElseThrow(EducationSystemRequiredException::new);
    }

    /**
     * Resolve the education system and load its JPA entity.
     *
     * <p><strong>Performs a database query.</strong> Use this only when you
     * need the full {@link EducationSystemEntity} for persistence (e.g.,
     * assigning a foreign key on a new entity). For read-only lookups prefer
     * {@link #resolve(Long, String)} or {@link #require(Long, String)}.
     *
     * @throws EducationSystemRequiredException when no system is resolved
     * @throws NotFoundException when the resolved system is not found in the database
     */
    public EducationSystemEntity requireEntity(Long educationSystemId, String educationSystemCode) {
        EducationContextData data = require(educationSystemId, educationSystemCode);
        return lookupService.findEntityById(data.id())
                .orElseThrow(() -> new NotFoundException(
                    "Education system '%s' (id=%d) not found in database".formatted(data.code(), data.id())));
    }

    /**
     * Internal resolution chain — single source of truth.
     *
     * <p>Does not query the database when the context is already populated
     * (the context was filled from the HTTP header by
     * {@link EducationContextFilter}).
     *
     * <p>The {@code educationSystemCode} is normalised (trim, blank check,
     * uppercase via {@link Locale#ROOT}) before any database lookup, making
     * this method completely HTTP-independent.
     */
    Optional<EducationContextData> resolveFromSources(Long educationSystemId, String educationSystemCode) {
        if (context.hasCurrent()) {
            return context.getCurrent();
        }
        if (educationSystemId != null) {
            return lookupService.findById(educationSystemId);
        }
        if (educationSystemCode != null) {
            String normalizedCode = normalizeCode(educationSystemCode);
            if (normalizedCode != null) {
                return lookupService.findActiveByCode(normalizedCode);
            }
        }
        return Optional.empty();
    }

    private static String normalizeCode(String code) {
        String trimmed = code.trim();
        if (trimmed.isEmpty()) {
            return null;
        }
        return trimmed.toUpperCase(Locale.ROOT);
    }
}
