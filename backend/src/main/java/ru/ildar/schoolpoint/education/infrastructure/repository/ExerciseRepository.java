package ru.ildar.schoolpoint.education.infrastructure.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.education.application.port.out.ExercisePersistencePort;
import ru.ildar.schoolpoint.education.domain.model.Activity;
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.education.domain.model.ExerciseStatus;
import ru.ildar.schoolpoint.education.domain.model.ExerciseType;

import java.util.List;
import java.util.Optional;

/**
 * Package-private JPA repository for {@link Exercise}.
 *
 * <p>This interface is intentionally restricted to the {@code infrastructure.repository}
 * package. All application-layer consumers MUST depend on {@link ExercisePersistencePort}
 * (injected via Spring) rather than on this type directly.
 *
 * <p>Inherited mutating operations that bypass school scoping (saveAll, deleteAll, etc.)
 * are explicitly blocked with {@link UnsupportedOperationException}.
 * The remaining {@code save()} must only be invoked through
 * {@code ExerciseCommandService} after explicit school ownership validation.
 */
@Repository
interface ExerciseRepository extends JpaRepository<Exercise, Long>, ExercisePersistencePort {

    // ── Blocked inherited methods (multi-tenancy safety) ──────────────────
    // JpaRepository exposes operations that do not carry school context.
    // Unsafe read/delete/mutate operations are explicitly blocked here.
    // save() remains available but must only be called through the command
    // service after explicit school ownership validation.

    @Override
    default Optional<Exercise> findById(Long id) {
        throw new UnsupportedOperationException(
            "ExerciseRepository.findById(id) is blocked for multi-tenancy safety. " +
            "Use findByIdAndSchoolId(id, schoolId) instead.");
    }

    @Override
    default List<Exercise> findAll() {
        throw new UnsupportedOperationException(
            "ExerciseRepository.findAll() is blocked for multi-tenancy safety. " +
            "Use findBySchoolIdOrderByCreatedAtDesc(schoolId, pageable) instead.");
    }

    @Override
    default List<Exercise> findAllById(Iterable<Long> ids) {
        throw new UnsupportedOperationException(
            "ExerciseRepository.findAllById(ids) is blocked for multi-tenancy safety. " +
            "Use school-scoped queries instead.");
    }

    @Override
    default void deleteById(Long id) {
        throw new UnsupportedOperationException(
            "ExerciseRepository.deleteById(id) is blocked for multi-tenancy safety. " +
            "Use softDeleteByIdsAndSchoolId(ids, schoolId) or ExerciseCommandService.delete() instead.");
    }

    @Override
    default void deleteAll() {
        throw new UnsupportedOperationException(
            "ExerciseRepository.deleteAll() is blocked for multi-tenancy safety.");
    }

    @Override
    default void deleteAllById(Iterable<? extends Long> ids) {
        throw new UnsupportedOperationException(
            "ExerciseRepository.deleteAllById(ids) is blocked for multi-tenancy safety. " +
            "Use softDeleteByIdsAndSchoolId(ids, schoolId) instead.");
    }

    @Override
    default Exercise getReferenceById(Long id) {
        throw new UnsupportedOperationException(
            "ExerciseRepository.getReferenceById(id) is blocked for multi-tenancy safety. " +
            "Use findByIdAndSchoolId(id, schoolId) instead.");
    }

    @Override
    default boolean existsById(Long id) {
        throw new UnsupportedOperationException(
            "ExerciseRepository.existsById(id) is blocked for multi-tenancy safety. " +
            "Use existsByIdAndSchoolId(id, schoolId) or findByIdAndSchoolId(id, schoolId) instead.");
    }

    @Override
    default Page<Exercise> findAll(Pageable pageable) {
        throw new UnsupportedOperationException(
            "ExerciseRepository.findAll(Pageable) is blocked for multi-tenancy safety. " +
            "Use findBySchoolIdOrderByCreatedAtDesc(schoolId, pageable) instead.");
    }

    @Override
    default List<Exercise> findAll(Sort sort) {
        throw new UnsupportedOperationException(
            "ExerciseRepository.findAll(Sort) is blocked for multi-tenancy safety. " +
            "Use school-scoped queries instead.");
    }

    @Override
    default long count() {
        throw new UnsupportedOperationException(
            "ExerciseRepository.count() is blocked for multi-tenancy safety.");
    }

    @Override
    default void delete(Exercise entity) {
        throw new UnsupportedOperationException(
            "ExerciseRepository.delete(entity) is blocked for multi-tenancy safety. " +
            "Use ExerciseCommandService.delete() instead.");
    }

    @Override
    default void deleteAll(Iterable<? extends Exercise> entities) {
        throw new UnsupportedOperationException(
            "ExerciseRepository.deleteAll(entities) is blocked for multi-tenancy safety. " +
            "Use softDeleteByIdsAndSchoolId(ids, schoolId) instead.");
    }

    @Override
    default void deleteAllInBatch() {
        throw new UnsupportedOperationException(
            "ExerciseRepository.deleteAllInBatch() is blocked for multi-tenancy safety.");
    }

    @Override
    default void deleteAllInBatch(Iterable<Exercise> entities) {
        throw new UnsupportedOperationException(
            "ExerciseRepository.deleteAllInBatch(entities) is blocked for multi-tenancy safety.");
    }

    @Override
    default void deleteAllByIdInBatch(Iterable<Long> ids) {
        throw new UnsupportedOperationException(
            "ExerciseRepository.deleteAllByIdInBatch(ids) is blocked for multi-tenancy safety.");
    }

    @SuppressWarnings("unchecked")
    @Override
    default <S extends Exercise> List<S> saveAll(Iterable<S> entities) {
        throw new UnsupportedOperationException(
            "ExerciseRepository.saveAll is blocked for multi-tenancy safety. " +
            "Save entities individually through ExerciseCommandService with explicit ownership validation.");
    }

    // ── Safe school-scoped methods ───────────────────────────────────────

    @Query("SELECT e FROM Exercise e WHERE e.isDeleted = false AND e.id = :id " +
           "AND (e.schoolId = :schoolId OR e.schoolId IS NULL)")
    Optional<Exercise> findByIdAndSchoolId(@Param("id") Long id, @Param("schoolId") Long schoolId);

    /**
     * School-scoped exercise lookup with eagerly loaded questions.
     * Used by ExerciseSnapshotFactory to build immutable snapshots.
     */
    @EntityGraph(attributePaths = {"questions"})
    @Query("SELECT e FROM Exercise e WHERE e.isDeleted = false AND e.id = :id " +
           "AND (e.schoolId = :schoolId OR e.schoolId IS NULL)")
    Optional<Exercise> findByIdAndSchoolIdWithQuestions(@Param("id") Long id, @Param("schoolId") Long schoolId);

    @Query("SELECT e FROM Exercise e WHERE e.isDeleted = true AND e.id = :id " +
           "AND (e.schoolId = :schoolId OR e.schoolId IS NULL)")
    Optional<Exercise> findDeletedByIdAndSchoolId(@Param("id") Long id, @Param("schoolId") Long schoolId);

    @Query("SELECT CASE WHEN COUNT(e) > 0 THEN true ELSE false END " +
           "FROM Exercise e WHERE e.id = :id AND e.isDeleted = false " +
           "AND (e.schoolId = :schoolId OR e.schoolId IS NULL)")
    boolean existsByIdAndSchoolId(@Param("id") Long id, @Param("schoolId") Long schoolId);

    @Query("SELECT CASE WHEN COUNT(e) > 0 THEN true ELSE false END " +
           "FROM Exercise e WHERE e.id = :id AND e.isDeleted = false " +
           "AND e.schoolId = :schoolId")
    boolean existsByIdAndStrictSchoolId(@Param("id") Long id, @Param("schoolId") Long schoolId);

    @Query("SELECT e FROM Exercise e WHERE e.isDeleted = false " +
           "AND (e.schoolId = :schoolId OR e.schoolId IS NULL) " +
           "ORDER BY e.createdAt DESC")
    Page<Exercise> findBySchoolIdOrderByCreatedAtDesc(@Param("schoolId") Long schoolId, Pageable pageable);

    @Query("SELECT e FROM Exercise e WHERE e.isDeleted = false " +
           "AND (e.schoolId = :schoolId OR e.schoolId IS NULL) " +
           "AND (LOWER(e.title) LIKE :search OR LOWER(e.code) LIKE :search)")
    Page<Exercise> searchBySchoolIdAndTitleOrCode(@Param("schoolId") Long schoolId,
                                                   @Param("search") String search,
                                                   Pageable pageable);

    @Query("SELECT e FROM Exercise e WHERE e.isDeleted = false " +
           "AND (e.schoolId = :schoolId OR e.schoolId IS NULL) " +
           "AND (:type IS NULL OR e.exerciseType = :type) " +
           "AND (:status IS NULL OR e.status = :status) " +
           "AND (:topicId IS NULL OR e.id IN (SELECT et.exerciseId FROM ru.ildar.schoolpoint.education.domain.model.ExerciseTopic et WHERE et.topicId = :topicId))")
    Page<Exercise> findBySchoolIdAndFilters(
            @Param("schoolId") Long schoolId,
            @Param("type") ExerciseType type,
            @Param("status") ExerciseStatus status,
            @Param("topicId") Long topicId,
            Pageable pageable);

    @Query("SELECT e FROM Exercise e WHERE e.isDeleted = false " +
           "AND (e.schoolId = :schoolId OR e.schoolId IS NULL) " +
           "AND (:search IS NULL OR LOWER(e.title) LIKE :search OR LOWER(e.code) LIKE :search) " +
           "AND (:type IS NULL OR e.exerciseType = :type) " +
           "AND (:status IS NULL OR e.status = :status) " +
           "AND (:topicId IS NULL OR e.id IN (SELECT et.exerciseId FROM ru.ildar.schoolpoint.education.domain.model.ExerciseTopic et WHERE et.topicId = :topicId)) " +
           "AND (:subjectId IS NULL OR e.subjectId = :subjectId)")
    Page<Exercise> findBySchoolIdAndFiltersWithSearch(
            @Param("schoolId") Long schoolId,
            @Param("search") String search,
            @Param("type") ExerciseType type,
            @Param("status") ExerciseStatus status,
            @Param("topicId") Long topicId,
            @Param("subjectId") Long subjectId,
            Pageable pageable);

    @Query("SELECT e FROM Exercise e WHERE e.isDeleted = false " +
           "AND (e.schoolId = :schoolId OR e.schoolId IS NULL) " +
           "AND (:type IS NULL OR e.exerciseType = :type) " +
           "AND (:status IS NULL OR e.status = :status) " +
           "AND (:topicId IS NULL OR e.id IN (SELECT et.exerciseId FROM ru.ildar.schoolpoint.education.domain.model.ExerciseTopic et WHERE et.topicId = :topicId))")
    Page<Exercise> findBySchoolIdAndFiltersWithoutSubject(
            @Param("schoolId") Long schoolId,
            @Param("type") ExerciseType type,
            @Param("status") ExerciseStatus status,
            @Param("topicId") Long topicId,
            Pageable pageable);

    boolean existsByCodeAndIsDeletedFalse(String code);

    boolean existsByCodeAndIdNotAndIsDeletedFalse(String code, Long excludeId);

    @Query(value = "SELECT nextval('exercise_code_seq')", nativeQuery = true)
    Long getNextExerciseCodeSequenceValue();

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("UPDATE Exercise e SET e.usageCount = e.usageCount + 1 " +
           "WHERE e.id = :id AND e.isDeleted = false " +
           "AND (e.schoolId = :schoolId OR e.schoolId IS NULL)")
    int incrementUsageCount(@Param("id") Long id, @Param("schoolId") Long schoolId);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("UPDATE Exercise e SET e.usageCount = GREATEST(0, e.usageCount - 1) " +
           "WHERE e.id = :id AND e.isDeleted = false " +
           "AND (e.schoolId = :schoolId OR e.schoolId IS NULL)")
    int decrementUsageCount(@Param("id") Long id, @Param("schoolId") Long schoolId);

    @Modifying
    @Query("UPDATE Exercise e SET e.isDeleted = true, e.deletedAt = :deletedAt " +
           "WHERE e.id IN :ids AND e.schoolId = :schoolId AND e.isDeleted = false")
    int softDeleteByIdsAndSchoolId(@Param("ids") List<Long> ids, @Param("schoolId") Long schoolId,
                                   @Param("deletedAt") java.time.Instant deletedAt);

    @Query("SELECT COUNT(a) FROM Activity a WHERE a.isDeleted = false AND a.exerciseId = :exerciseId")
    long countActiveActivitiesByExerciseId(@Param("exerciseId") Long exerciseId);

    // ── Visibility-aware queries ────────────────────────────────────────

    String VISIBILITY_PREDICATE =
        "AND ((e.status = ru.ildar.schoolpoint.education.domain.model.ExerciseStatus.DRAFT " +
        "AND e.createdBy = :currentUserId) " +
        "OR (e.status <> ru.ildar.schoolpoint.education.domain.model.ExerciseStatus.DRAFT " +
        "AND (e.visibilityScope <> ru.ildar.schoolpoint.cmf.domain.enums.VisibilityScope.PRIVATE " +
        "OR e.createdBy = :currentUserId)))";

    @Query("SELECT e FROM Exercise e WHERE e.isDeleted = false " +
           "AND (e.schoolId = :schoolId OR e.schoolId IS NULL) " +
           VISIBILITY_PREDICATE +
           " AND e.id = :id")
    Optional<Exercise> findByIdAndSchoolIdVisible(@Param("id") Long id, @Param("schoolId") Long schoolId,
                                                  @Param("currentUserId") Long currentUserId);

    @Query("SELECT e FROM Exercise e WHERE e.isDeleted = false " +
           "AND (e.schoolId = :schoolId OR e.schoolId IS NULL) " +
           VISIBILITY_PREDICATE +
           " ORDER BY e.createdAt DESC")
    Page<Exercise> findVisibleBySchoolIdOrderByCreatedAtDesc(@Param("schoolId") Long schoolId,
                                                             @Param("currentUserId") Long currentUserId,
                                                             Pageable pageable);

    @Query("SELECT e FROM Exercise e WHERE e.isDeleted = false " +
           "AND (e.schoolId = :schoolId OR e.schoolId IS NULL) " +
           "AND (LOWER(e.title) LIKE :search OR LOWER(e.code) LIKE :search) " +
           VISIBILITY_PREDICATE)
    Page<Exercise> searchVisibleBySchoolIdAndTitleOrCode(@Param("schoolId") Long schoolId,
                                                         @Param("currentUserId") Long currentUserId,
                                                         @Param("search") String search,
                                                         Pageable pageable);

    @Query("SELECT e FROM Exercise e WHERE e.isDeleted = false " +
           "AND (e.schoolId = :schoolId OR e.schoolId IS NULL) " +
           "AND (:search IS NULL OR LOWER(e.title) LIKE :search OR LOWER(e.code) LIKE :search) " +
           "AND (:type IS NULL OR e.exerciseType = :type) " +
           "AND (:status IS NULL OR e.status = :status) " +
           "AND (:topicId IS NULL OR e.id IN (SELECT et.exerciseId FROM ru.ildar.schoolpoint.education.domain.model.ExerciseTopic et WHERE et.topicId = :topicId)) " +
           "AND (:subjectId IS NULL OR e.subjectId = :subjectId) " +
           "AND (:gradeId IS NULL OR e.id IN (SELECT eg.exerciseId FROM ru.ildar.schoolpoint.education.domain.model.ExerciseGrade eg WHERE eg.programGradeId = :gradeId)) " +
           VISIBILITY_PREDICATE)
    Page<Exercise> findVisibleBySchoolIdAndFiltersWithSearch(
            @Param("schoolId") Long schoolId,
            @Param("currentUserId") Long currentUserId,
            @Param("search") String search,
            @Param("type") ExerciseType type,
            @Param("status") ExerciseStatus status,
            @Param("topicId") Long topicId,
            @Param("subjectId") Long subjectId,
            @Param("gradeId") Long gradeId,
            Pageable pageable);
}
