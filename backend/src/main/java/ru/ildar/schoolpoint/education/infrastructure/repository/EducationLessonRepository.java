package ru.ildar.schoolpoint.education.infrastructure.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.education.domain.model.Lesson;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;

@Repository
public interface EducationLessonRepository extends JpaRepository<Lesson, Long> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT l FROM Lesson l WHERE l.id = :id AND l.isDeleted = false")
    Optional<Lesson> findByIdForUpdate(@Param("id") Long id);

    @EntityGraph(attributePaths = {"topic", "activities"})
    Optional<Lesson> findByIdAndTopicIdAndIsDeletedFalse(Long id, Long topicId);

    @EntityGraph(attributePaths = {"topic", "activities"})
    Optional<Lesson> findByIdAndIsDeletedFalse(Long id);

    @EntityGraph(attributePaths = {"topic"})
    Page<Lesson> findByIsDeletedFalse(Pageable pageable);

    @EntityGraph(attributePaths = {"topic"})
    @Query("SELECT l FROM Lesson l WHERE l.isDeleted = false AND " +
           "(:search IS NULL OR LOWER(l.title) LIKE :search OR LOWER(l.code) LIKE :search)")
    Page<Lesson> search(@Param("search") String search, Pageable pageable);

    @EntityGraph(attributePaths = {"topic"})
    @Query("SELECT l FROM Lesson l WHERE l.isDeleted = false AND l.topic.id = :topicId AND " +
           "(:search IS NULL OR LOWER(l.title) LIKE :search OR LOWER(l.code) LIKE :search)")
    Page<Lesson> searchByTopicId(@Param("topicId") Long topicId,
                                 @Param("search") String search,
                                 Pageable pageable);

    @EntityGraph(attributePaths = {"topic"})
    Page<Lesson> findByTopicIdAndIsDeletedFalse(Long topicId, Pageable pageable);

    @EntityGraph(attributePaths = {"topic"})
    List<Lesson> findByTopicIdAndIsDeletedFalseOrderBySortOrderAsc(Long topicId);

    @EntityGraph(attributePaths = {"topic"})
    @Query("SELECT l FROM Lesson l WHERE l.isDeleted = false AND l.topic.id = :topicId " +
           "AND l.id IN :ids ORDER BY l.sortOrder ASC")
    List<Lesson> findActiveByTopicIdAndIds(@Param("topicId") Long topicId, @Param("ids") List<Long> ids);

    /**
     * Считает уроки темы, которые участвуют в агрегатах ({@code lessonCount}).
     * <p>
     * Учитываются только {@code DRAFT} и {@code PUBLISHED}; {@code ARCHIVED}
     * и удалённые ({@code isDeleted = true}) уроки исключаются.
     */
    @Query("SELECT COUNT(l) FROM Lesson l " +
           "WHERE l.isDeleted = false " +
           "AND l.status IN (" +
           "ru.ildar.schoolpoint.education.domain.model.LessonStatus.DRAFT, " +
           "ru.ildar.schoolpoint.education.domain.model.LessonStatus.PUBLISHED) " +
           "AND l.topic.id = :topicId")
    long countByTopicIdAndIsDeletedFalse(@Param("topicId") Long topicId);

    @Query("SELECT COALESCE(MAX(l.sortOrder), 0) FROM Lesson l " +
           "WHERE l.topic.id = :topicId AND l.isDeleted = false")
    int maxSortOrderByTopicId(@Param("topicId") Long topicId);

    /**
     * Групповой счётчик уроков по темам для агрегатов ({@code lessonsActualTotal} /
     * {@code lessonCount}).
     * <p>
     * Учитываются только {@code DRAFT} и {@code PUBLISHED}; {@code ARCHIVED}
     * и удалённые ({@code isDeleted = true}) уроки исключаются.
     */
    @Query("SELECT l.topic.id, COUNT(l) FROM Lesson l " +
           "WHERE l.isDeleted = false " +
           "AND l.status IN (" +
           "ru.ildar.schoolpoint.education.domain.model.LessonStatus.DRAFT, " +
           "ru.ildar.schoolpoint.education.domain.model.LessonStatus.PUBLISHED) " +
           "AND l.topic.id IN :topicIds GROUP BY l.topic.id")
    List<Object[]> countByTopicIdsGrouped(@Param("topicIds") List<Long> topicIds);

    boolean existsByTopicIdAndCodeAndIsDeletedFalse(Long topicId, String code);

    boolean existsByTopicIdAndCodeAndIdNotAndIsDeletedFalse(Long topicId, String code, Long excludeId);

    boolean existsByTopicIdAndIsDeletedFalse(Long topicId);

    @Query("SELECT COUNT(l) > 0 FROM Lesson l JOIN l.topic t JOIN t.programGradeSubject pgs " +
           "WHERE l.isDeleted = false AND t.isDeleted = false AND pgs.isDeleted = false " +
           "AND pgs.programGrade.id = :programGradeId")
    boolean existsByProgramGradeIdAndIsDeletedFalse(@Param("programGradeId") Long programGradeId);

    @Query("SELECT COUNT(l) > 0 FROM Lesson l JOIN l.topic t JOIN t.programGradeSubject pgs " +
           "JOIN pgs.programGrade pg " +
           "WHERE l.isDeleted = false AND t.isDeleted = false AND pgs.isDeleted = false " +
           "AND pg.isDeleted = false AND pg.program.id = :programId")
    boolean existsByProgramIdAndIsDeletedFalse(@Param("programId") Long programId);

    @Query("SELECT l FROM Lesson l WHERE l.topic.id IN :topicIds")
    List<Lesson> findByTopicIdIn(@Param("topicIds") List<Long> topicIds);

    @Modifying
    @Query("DELETE FROM Lesson l WHERE l.topic.id IN :topicIds")
    void deleteByTopicIdIn(@Param("topicIds") List<Long> topicIds);

    @EntityGraph(attributePaths = {"topic"})
    @Query("SELECT l FROM Lesson l WHERE l.isDeleted = false AND l.status = 'DRAFT' AND l.createdBy = :userId ORDER BY l.updatedAt DESC, l.id DESC")
    Page<Lesson> findDraftLessonsByUserId(@Param("userId") Long userId, Pageable pageable);

    /**
     * Поиск урока по {@code code} в рамках Topic.
     * Используется {@link ru.ildar.schoolpoint.education.application.service.EditableStructureResolver}
     * для маппинга урока между опубликованной и черновой версиями программы (ADR-014).
     */
    @EntityGraph(attributePaths = {"topic"})
    Optional<Lesson> findByTopicIdAndCodeAndIsDeletedFalse(
            @Param("topicId") Long topicId,
            @Param("code") String code);
}
