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
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.domain.model.TopicStatus;
import ru.ildar.schoolpoint.school.entity.SchoolClassEntity;

import jakarta.persistence.LockModeType;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface EducationTopicRepository extends JpaRepository<Topic, Long> {

    @EntityGraph(attributePaths = {"programGradeSubject"})
    Optional<Topic> findByIdAndIsDeletedFalse(Long id);

    /**
     * Блокирующее чтение Topic (PESSIMISTIC_WRITE).
     * <p>
     * Используется для сериализации аллокации {@code sort_order} новых уроков:
     * параллельные {@code POST .../lessons} сериализуются на строке Topic,
     * исключая race condition {@code MAX(sort_order) + 1}.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @EntityGraph(attributePaths = {"programGradeSubject"})
    @Query("SELECT t FROM Topic t WHERE t.id = :id AND t.isDeleted = false")
    Optional<Topic> findByIdForUpdate(@Param("id") Long id);

    @EntityGraph(attributePaths = {"programGradeSubject"})
    Optional<Topic> findByIdAndProgramGradeSubjectIdAndIsDeletedFalse(Long id, Long programGradeSubjectId);

    @EntityGraph(attributePaths = {"programGradeSubject"})
    @Query("SELECT t FROM Topic t WHERE t.isDeleted = false AND t.programGradeSubject.id = :subjectId")
    Page<Topic> findAllBySubject(@Param("subjectId") Long subjectId, Pageable pageable);

    @EntityGraph(attributePaths = {"programGradeSubject"})
    @Query("SELECT t FROM Topic t WHERE t.isDeleted = false AND t.programGradeSubject.id = :subjectId AND " +
           "t.status = :status")
    Page<Topic> findAllBySubjectAndStatus(@Param("subjectId") Long subjectId,
                                          @Param("status") TopicStatus status,
                                          Pageable pageable);

    @EntityGraph(attributePaths = {"programGradeSubject"})
    @Query("SELECT t FROM Topic t WHERE t.isDeleted = false AND t.programGradeSubject.id = :subjectId AND " +
           "(LOWER(t.title) LIKE LOWER(CONCAT('%', :search, '%')) " +
           "OR LOWER(t.code) LIKE LOWER(CONCAT('%', :search, '%')))")
    Page<Topic> findAllBySubjectAndText(@Param("subjectId") Long subjectId,
                                        @Param("search") String search,
                                        Pageable pageable);

    @EntityGraph(attributePaths = {"programGradeSubject"})
    @Query("SELECT t FROM Topic t WHERE t.isDeleted = false AND t.programGradeSubject.id = :subjectId AND " +
           "(LOWER(t.title) LIKE LOWER(CONCAT('%', :search, '%')) " +
           "OR LOWER(t.code) LIKE LOWER(CONCAT('%', :search, '%'))) AND " +
           "t.status = :status")
    Page<Topic> findAllBySubjectTextAndStatus(@Param("subjectId") Long subjectId,
                                               @Param("search") String search,
                                               @Param("status") TopicStatus status,
                                               Pageable pageable);

    @EntityGraph(attributePaths = {"programGradeSubject"})
    List<Topic> findByProgramGradeSubjectIdAndIsDeletedFalseOrderBySortOrderAsc(Long programGradeSubjectId);

    @EntityGraph(attributePaths = {"programGradeSubject"})
    @Query("SELECT t FROM Topic t WHERE t.isDeleted = false AND " +
           "t.programGradeSubject.id = :subjectId AND t.id IN :ids ORDER BY t.sortOrder ASC")
    List<Topic> findActiveByIds(@Param("subjectId") Long subjectId, @Param("ids") List<Long> ids);

    boolean existsByProgramGradeSubjectIdAndSortOrderAndIsDeletedFalse(Long programGradeSubjectId, Integer sortOrder);

    boolean existsByProgramGradeSubjectIdAndSortOrderAndIdNotAndIsDeletedFalse(Long programGradeSubjectId, Integer sortOrder, Long excludeId);

    boolean existsByProgramGradeSubjectIdAndTitleAndIsDeletedFalse(Long programGradeSubjectId, String title);

    @Query("SELECT COALESCE(MAX(t.sortOrder), 0) FROM Topic t " +
           "WHERE t.programGradeSubject.id = :subjectId AND t.isDeleted = false")
    int maxSortOrderByProgramGradeSubjectId(@Param("subjectId") Long subjectId);

    long countByProgramGradeSubjectIdAndIsDeletedFalse(Long programGradeSubjectId);

    boolean existsByProgramGradeSubjectIdAndIsDeletedFalse(Long programGradeSubjectId);

    @Query("SELECT COUNT(t) > 0 FROM Topic t JOIN t.programGradeSubject pgs " +
           "WHERE t.isDeleted = false AND pgs.isDeleted = false AND pgs.programGrade.id = :programGradeId")
    boolean existsByProgramGradeIdAndIsDeletedFalse(@Param("programGradeId") Long programGradeId);

    @Query("SELECT COUNT(t) > 0 FROM Topic t JOIN t.programGradeSubject pgs " +
           "JOIN pgs.programGrade pg " +
           "WHERE t.isDeleted = false AND pgs.isDeleted = false AND pg.isDeleted = false " +
           "AND pg.program.id = :programId")
    boolean existsByProgramIdAndIsDeletedFalse(@Param("programId") Long programId);

    /**
     * Загрузка тем по списку идентификаторов {@code ProgramGradeSubject} (batch-загрузка).
     * Возвращает только неудаленные темы ({@code is_deleted = false}) — фильтрация
     * выполняется на уровне SQL-запроса, дополнительная фильтрация в сервисе не требуется.
     * <p>
     * Статус родительского {@code ProgramGradeSubject} (например, его {@code isDeleted})
     * намеренно не фильтруется: контракт метода — только {@code Topic.isDeleted}.
     * Вызывающий код передаёт идентификаторы активных {@code ProgramGradeSubject}.
     * <p>
     * {@code @EntityGraph} подтягивает только {@code programGradeSubject} в том же
     * SQL-запросе (JOIN FETCH). Вложенные связи ({@code programGradeSubject.subject},
     * {@code programGrade}, {@code program}) намеренно не загружаются; если они
     * понадобятся потребителю (например, {@code TopicMapper}), graph нужно расширить.
     * <p>
     * Параметр имеет тип {@link Collection}, чтобы принимать любую коллекцию
     * идентификаторов (List, Set и т.п.), а не только {@link List}.
     */
    @EntityGraph(attributePaths = {"programGradeSubject"})
    @Query("SELECT t FROM Topic t WHERE t.isDeleted = false AND t.programGradeSubject.id IN :programGradeSubjectIds")
    List<Topic> findByProgramGradeSubjectIdInAndIsDeletedFalse(
            @Param("programGradeSubjectIds") Collection<Long> programGradeSubjectIds);

    @Modifying
    @Query("DELETE FROM Topic t WHERE t.programGradeSubject.id IN :programGradeSubjectIds")
    void deleteByProgramGradeSubjectIdIn(@Param("programGradeSubjectIds") List<Long> programGradeSubjectIds);

    /**
     * Поиск темы по {@code code} в рамках ProgramGradeSubject.
     * Используется {@link ru.ildar.schoolpoint.education.application.service.EditableStructureResolver}
     * для маппинга темы между опубликованной и черновой версиями программы (ADR-014).
     */
    @EntityGraph(attributePaths = {"programGradeSubject"})
    Optional<Topic> findByProgramGradeSubjectIdAndCodeAndIsDeletedFalse(
            @Param("programGradeSubjectId") Long programGradeSubjectId,
            @Param("code") String code);

    /**
     * School-scoped topic lookup. Returns the topic if it exists, is not deleted,
     * and its education system is used by the given school via a SchoolClass.
     */
    @EntityGraph(attributePaths = {"programGradeSubject"})
    @Query("SELECT t FROM Topic t " +
           "JOIN t.programGradeSubject pgs " +
           "JOIN pgs.programGrade pg " +
           "JOIN pg.program p " +
           "WHERE t.id = :topicId AND t.isDeleted = false " +
           "AND EXISTS (" +
           "  SELECT 1 FROM SchoolClassEntity sc " +
           "  WHERE sc.school.id = :schoolId " +
           "  AND sc.localEducationSystem.id = p.educationSystem.id" +
           ")")
    Optional<Topic> findByIdAndSchoolId(@Param("topicId") Long topicId,
                                         @Param("schoolId") Long schoolId);

    /**
     * System-scoped topic lookup. Returns the topic if it exists and is not deleted.
     * System-wide topics are those whose education system is not restricted to a single school.
     */
    @EntityGraph(attributePaths = {"programGradeSubject"})
    @Query("SELECT t FROM Topic t " +
            "WHERE t.id = :topicId AND t.isDeleted = false")
    Optional<Topic> findSystemTopicById(@Param("topicId") Long topicId);

    @EntityGraph(attributePaths = {"programGradeSubject"})
    @Query("SELECT t FROM Topic t " +
            "JOIN t.programGradeSubject pgs " +
            "JOIN pgs.programGrade pg " +
            "WHERE t.isDeleted = false AND pgs.isDeleted = false AND pg.isDeleted = false " +
            "AND t.status = ru.ildar.schoolpoint.education.domain.model.TopicStatus.PUBLISHED " +
            "AND pg.program.id = :programId AND pgs.subject.id = :subjectId " +
            "ORDER BY t.sortOrder ASC")
    List<Topic> findByProgramIdAndSubjectId(@Param("programId") Long programId,
                                            @Param("subjectId") Long subjectId);

    @EntityGraph(attributePaths = {"programGradeSubject"})
    @Query("SELECT t FROM Topic t " +
            "JOIN t.programGradeSubject pgs " +
            "JOIN pgs.programGrade pg " +
            "WHERE t.isDeleted = false AND pgs.isDeleted = false AND pg.isDeleted = false " +
            "AND pg.program.id = :programId " +
            "ORDER BY t.sortOrder ASC")
    List<Topic> findByProgramId(@Param("programId") Long programId);

    @EntityGraph(attributePaths = {
            "programGradeSubject",
            "programGradeSubject.programGrade",
            "programGradeSubject.programGrade.program"
    })
    @Query("SELECT t FROM Topic t " +
            "JOIN t.programGradeSubject pgs " +
            "JOIN pgs.programGrade pg " +
            "WHERE t.isDeleted = false AND pgs.isDeleted = false AND pg.isDeleted = false " +
            "AND pg.program.id IN :programIds " +
            "ORDER BY pg.program.id, t.sortOrder ASC")
    List<Topic> findByProgramIdIn(@Param("programIds") Collection<Long> programIds);
}
