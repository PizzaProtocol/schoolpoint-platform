package ru.ildar.schoolpoint.education.infrastructure.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.education.domain.model.Activity;

import java.util.List;
import java.util.Optional;

@Repository
public interface EducationActivityRepository extends JpaRepository<Activity, Long> {

    @EntityGraph(attributePaths = {"lesson"})
    Optional<Activity> findByIdAndLessonIdAndIsDeletedFalse(Long id, Long lessonId);

    @EntityGraph(attributePaths = {"lesson"})
    Optional<Activity> findByIdAndIsDeletedFalse(Long id);

    @EntityGraph(attributePaths = {"lesson"})
    Page<Activity> findByLessonIdAndIsDeletedFalse(Long lessonId, Pageable pageable);

    @EntityGraph(attributePaths = {"lesson"})
    @Query("SELECT a FROM Activity a WHERE a.isDeleted = false AND a.lesson.id = :lessonId " +
           "AND (LOWER(a.title) LIKE :search OR LOWER(a.code) LIKE :search)")
    Page<Activity> searchByLessonId(@Param("lessonId") Long lessonId,
                                    @Param("search") String search,
                                    Pageable pageable);

    @EntityGraph(attributePaths = {"lesson"})
    @Query("SELECT a FROM Activity a WHERE a.isDeleted = false AND a.lesson.id = :lessonId " +
           "AND a.id IN :ids ORDER BY a.sortOrder ASC")
    List<Activity> findActiveByLessonIdAndIds(@Param("lessonId") Long lessonId, @Param("ids") List<Long> ids);

    @EntityGraph(attributePaths = {"lesson"})
    List<Activity> findByLessonIdAndIsDeletedFalseOrderBySortOrderAsc(Long lessonId);

    /**
     * Максимальный {@code sortOrder} для урока по ВСЕМ записям (включая soft-deleted).
     * <p>
     * Полный constraint {@code uk_activity_lesson_sort UNIQUE (lesson_id, sort_order)}
     * покрывает и удалённые строки, поэтому MAX обязан учитывать их —
     * иначе {@code MAX(active)+1} может совпасть с sortOrder мягко удалённой записи
     * и INSERT упадёт с {@code duplicate key}.
     */
    @Query("SELECT COALESCE(MAX(a.sortOrder), 0) FROM Activity a WHERE a.lesson.id = :lessonId")
    Integer findMaxSortOrderByLessonId(@Param("lessonId") Long lessonId);

    @Query("SELECT COUNT(a) FROM Activity a WHERE a.isDeleted = false AND a.lesson.topic.id = :topicId")
    long countByLessonTopicIdAndIsDeletedFalse(@Param("topicId") Long topicId);

    @Query("SELECT a.lesson.topic.id, COUNT(a) FROM Activity a " +
           "WHERE a.isDeleted = false AND a.lesson.topic.id IN :topicIds GROUP BY a.lesson.topic.id")
    List<Object[]> countByTopicIdsGrouped(@Param("topicIds") List<Long> topicIds);

    boolean existsByLessonIdAndCodeAndIsDeletedFalse(Long lessonId, String code);

    boolean existsByLessonIdAndCodeAndIdNotAndIsDeletedFalse(Long lessonId, String code, Long excludeId);

    boolean existsByLessonIdAndIsDeletedFalse(Long lessonId);

    @Modifying
    @Query("DELETE FROM Activity a WHERE a.lesson.id IN :lessonIds")
    void deleteByLessonIdIn(@Param("lessonIds") List<Long> lessonIds);

    /**
     * Поиск активности по {@code code} в рамках Lesson.
     * Используется {@link ru.ildar.schoolpoint.education.application.service.EditableStructureResolver}
     * для маппинга активности между опубликованной и черновой версиями программы (ADR-014).
     */
    @EntityGraph(attributePaths = {"lesson"})
    Optional<Activity> findByLessonIdAndCodeAndIsDeletedFalse(
            @Param("lessonId") Long lessonId,
            @Param("code") String code);

    @Query("SELECT a FROM Activity a WHERE a.isDeleted = false AND a.exerciseId = :exerciseId")
    List<Activity> findByExerciseIdAndIsDeletedFalse(@Param("exerciseId") Long exerciseId);
}
