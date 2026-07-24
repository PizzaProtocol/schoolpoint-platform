package ru.ildar.schoolpoint.education.context;

import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.dictionary.educationsystem.entity.EducationSystemEntity;
import ru.ildar.schoolpoint.dictionary.educationsystem.repository.EducationSystemRepository;

import java.util.Locale;
import java.util.Optional;

/**
 * Service responsible for looking up education systems and converting
 * JPA entities into value objects.
 *
 * <p>This is the single place that depends on
 * {@link EducationSystemRepository} for lookups, keeping both the
 * filter layer and the resolver free of persistence concerns.
 */
@Service
public class EducationSystemLookupService {

    private final EducationSystemRepository repository;

    public EducationSystemLookupService(EducationSystemRepository repository) {
        this.repository = repository;
    }

    /**
     * Find an education system by ID and convert to value object.
     *
     * @param id the entity ID
     * @return context data if found, empty otherwise
     */
    public Optional<EducationContextData> findById(Long id) {
        return repository.findById(id)
                .map(EducationContextData::from);
    }

    /**
     * Find an active education system by code (case-insensitive).
     *
     * @param code the raw code (will be trimmed and uppercased)
     * @return context data if found, empty otherwise
     */
    public Optional<EducationContextData> findActiveByCode(String code) {
        String normalizedCode = normalizeCode(code);
        return repository.findByCodeAndIsActiveTrue(normalizedCode)
                .map(EducationContextData::from);
    }

    /**
     * Look up an active education system by its code (case-insensitive).
     *
     * @param code the raw header value (will be trimmed and uppercased)
     * @return context data for the matched system
     * @throws InvalidEducationSystemException if no active system matches
     */
    public EducationContextData lookupByCode(String code) {
        return findActiveByCode(code)
                .orElseThrow(() -> new InvalidEducationSystemException(
                        "Education system with code '" + code + "' not found"));
    }

    /**
     * Load the full JPA entity by ID.
     *
     * @param id the entity ID
     * @return the entity if found, empty otherwise
     */
    public Optional<EducationSystemEntity> findEntityById(Long id) {
        return repository.findById(id);
    }

    private static String normalizeCode(String code) {
        if (code == null) {
            return null;
        }
        String trimmed = code.trim();
        if (trimmed.isEmpty()) {
            return null;
        }
        return trimmed.toUpperCase(Locale.ROOT);
    }
}
