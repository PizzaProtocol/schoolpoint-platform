package ru.ildar.schoolpoint.education.infrastructure.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.education.domain.model.ContentDifficulty;
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.education.domain.model.ExerciseStatus;
import ru.ildar.schoolpoint.education.domain.model.ExerciseType;

import java.util.List;
import java.util.Optional;

@Repository
public interface ExerciseRepository extends JpaRepository<Exercise, Long> {

    Optional<Exercise> findByIdAndIsDeletedFalse(Long id);

    Page<Exercise> findByIsDeletedFalseOrderByCreatedAtDesc(Pageable pageable);

    @Query("SELECT e FROM Exercise e WHERE e.isDeleted = false " +
           "AND (LOWER(e.title) LIKE :search OR LOWER(e.code) LIKE :search)")
    Page<Exercise> searchByTitleOrCode(@Param("search") String search, Pageable pageable);

    @Query("SELECT e FROM Exercise e WHERE e.isDeleted = false " +
           "AND (:type IS NULL OR e.exerciseType = :type) " +
           "AND (:difficulty IS NULL OR e.difficulty = :difficulty) " +
           "AND (:status IS NULL OR e.status = :status) " +
           "AND (:topicId IS NULL OR e.topicId = :topicId)")
    Page<Exercise> findByFilters(
            @Param("type") ExerciseType type,
            @Param("difficulty") ContentDifficulty difficulty,
            @Param("status") ExerciseStatus status,
            @Param("topicId") Long topicId,
            Pageable pageable);

    @Query("SELECT e FROM Exercise e WHERE e.isDeleted = false " +
           "AND (:search IS NULL OR LOWER(e.title) LIKE :search OR LOWER(e.code) LIKE :search) " +
           "AND (:type IS NULL OR e.exerciseType = :type) " +
           "AND (:difficulty IS NULL OR e.difficulty = :difficulty) " +
           "AND (:status IS NULL OR e.status = :status) " +
           "AND (:topicId IS NULL OR e.topicId = :topicId)")
    Page<Exercise> findByFiltersWithSearch(
            @Param("search") String search,
            @Param("type") ExerciseType type,
            @Param("difficulty") ContentDifficulty difficulty,
            @Param("status") ExerciseStatus status,
            @Param("topicId") Long topicId,
            Pageable pageable);

    boolean existsByCodeAndIsDeletedFalse(String code);

    boolean existsByCodeAndIdNotAndIsDeletedFalse(String code, Long excludeId);

    @Query("SELECT COUNT(e) FROM Exercise e WHERE e.isDeleted = false AND e.topicId = :topicId")
    long countByTopicIdAndIsDeletedFalse(@Param("topicId") Long topicId);

    @Query("SELECT COUNT(e) FROM Exercise e WHERE e.isDeleted = false AND e.topicId IN :topicIds GROUP BY e.topicId")
    List<Object[]> countByTopicIdsGrouped(@Param("topicIds") List<Long> topicIds);

    @Modifying
    @Query("UPDATE Exercise e SET e.isDeleted = true, e.deletedAt = FUNCTION('NOW') WHERE e.id IN :ids")
    void softDeleteByIds(@Param("ids") List<Long> ids);
}
