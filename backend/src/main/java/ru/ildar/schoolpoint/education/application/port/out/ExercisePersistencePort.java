package ru.ildar.schoolpoint.education.application.port.out;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.education.domain.model.ExerciseStatus;
import ru.ildar.schoolpoint.education.domain.model.ExerciseType;

import java.util.Optional;

/**
 * Outbound port for Exercise persistence operations.
 *
 * <p>All methods are school-scoped — they enforce multi-tenancy at the query level.
 * Direct access to {@code ExerciseRepository} is prohibited outside the
 * {@code infrastructure.repository} package; all consumers must depend on this port.
 *
 * <p>{@link #save} is restricted to ownership-verified mutations only.
 * Callers MUST verify school ownership before invoking save.
 */
public interface ExercisePersistencePort {

    /**
     * School-scoped exercise lookup. Returns the exercise if it exists,
     * is not deleted, and belongs to the given school or is system-wide.
     */
    Optional<Exercise> findByIdAndSchoolId(Long id, Long schoolId);

    /**
     * School-scoped lookup for soft-deleted exercises only.
     * Returns the exercise if it exists, is deleted, and belongs to the given school or is system-wide.
     */
    Optional<Exercise> findDeletedByIdAndSchoolId(Long id, Long schoolId);

    /**
     * School-scoped paginated listing ordered by creation date descending.
     * Includes school-owned and system-wide exercises.
     */
    Page<Exercise> findBySchoolIdOrderByCreatedAtDesc(Long schoolId, Pageable pageable);

    /**
     * School-scoped full-text search by title or code.
     */
    Page<Exercise> searchBySchoolIdAndTitleOrCode(Long schoolId, String search, Pageable pageable);

    /**
     * School-scoped filtered search with optional type, status, topic filters.
     */
    Page<Exercise> findBySchoolIdAndFiltersWithSearch(
            Long schoolId, String search,
            ExerciseType type, ExerciseStatus status,
            Long topicId, Pageable pageable);

    /**
     * Persists the exercise entity.
     *
     * <p>Note: Tenant scoping and ownership assertion MUST be guaranteed by the invoking
     * application service (e.g. {@code ExerciseCommandService} via {@code findExerciseInContext})
     * prior to calling save. The repository/adapter layer does NOT enforce ownership —
     * it blindly persists the entity as provided.
     */
    <S extends Exercise> S save(S exercise);

    /**
     * Increments usage counter if the exercise is accessible from the given school context.
     *
     * @return number of rows updated (0 if exercise not found or not accessible)
     */
    int incrementUsageCount(Long id, Long schoolId);

    /**
     * Decrements usage counter (floor 0) if the exercise is accessible from the given school context.
     *
     * @return number of rows updated (0 if exercise not found or not accessible)
     */
    int decrementUsageCount(Long id, Long schoolId);

    /**
     * Returns the next value from the global exercise code sequence.
     */
    Long getNextExerciseCodeSequenceValue();
}
