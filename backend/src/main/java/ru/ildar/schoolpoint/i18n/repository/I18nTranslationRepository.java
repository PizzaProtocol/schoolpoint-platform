package ru.ildar.schoolpoint.i18n.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import ru.ildar.schoolpoint.i18n.entity.I18nTranslationEntity;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface I18nTranslationRepository extends JpaRepository<I18nTranslationEntity, Long> {

    Optional<I18nTranslationEntity> findByTranslationKeyAndLanguage(String translationKey, String language);

    List<I18nTranslationEntity> findByTranslationKeyInAndLanguage(Collection<String> translationKeys, String language);

    List<I18nTranslationEntity> findByLanguage(String language);

    @Query("SELECT t.translationKey FROM I18nTranslationEntity t WHERE t.language = :language")
    List<String> findAllKeysByLanguage(@Param("language") String language);

    boolean existsByTranslationKeyAndLanguage(String translationKey, String language);

    /**
     * Searches translations for a given language by matching both translationKey
     * and value fields against a query string using a case-insensitive LIKE pattern.
     *
     * <p>Uses {@code LOWER} + {@code LIKE '%...%'} which performs a sequential
     * scan. This is acceptable for small to medium datasets because the
     * translations table contains a relatively small number of keys.
     *
     * <p>TODO: On large datasets (hundreds of thousands of rows) the sequential
     * scan becomes expensive. Consider adding a full-text index (e.g. PostgreSQL
     * GIN with {@code pg_trgm}) or switching to an external search engine to
     * keep response times predictable.
     */
    @Query("SELECT t FROM I18nTranslationEntity t WHERE t.language = :language "
            + "AND (LOWER(t.translationKey) LIKE LOWER(CONCAT('%', :query, '%')) "
            + "OR LOWER(t.value) LIKE LOWER(CONCAT('%', :query, '%')))")
    List<I18nTranslationEntity> searchByKeyOrValue(@Param("language") String language,
                                                    @Param("query") String query);

    /**
     * Deletes all translations for a given key across all languages in a single
     * bulk DELETE operation.
     *
     * <p>Unlike {@code deleteAllByTranslationKey()} or iterating over entities
     * and calling {@code delete()}, this method:
     * <ul>
     *   <li>Does NOT load entities into the persistence context.</li>
     *   <li>Does NOT trigger JPA lifecycle callbacks
     *       ({@code @PreRemove}, {@code @PostRemove}).</li>
     *   <li>Executes a single SQL {@code DELETE} statement.</li>
     * </ul>
     *
     * <p>Returns the number of deleted rows. The caller should check this
     * value to decide whether cache invalidation is necessary.
     */
    @Modifying
    @Query("DELETE FROM I18nTranslationEntity t WHERE t.translationKey = :translationKey")
    int deleteAllByTranslationKeyBulk(@Param("translationKey") String translationKey);
}
