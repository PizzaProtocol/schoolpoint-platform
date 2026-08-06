package ru.ildar.schoolpoint.education.infrastructure.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.domain.model.TopicStatus;

import java.util.List;
import java.util.Optional;

@Repository
public interface EducationTopicRepository extends JpaRepository<Topic, Long> {

    @EntityGraph(attributePaths = {"programGradeSubject"})
    Optional<Topic> findByIdAndIsDeletedFalse(Long id);

    @EntityGraph(attributePaths = {"programGradeSubject"})
    Optional<Topic> findByIdAndProgramGradeSubjectIdAndIsDeletedFalse(Long id, Long programGradeSubjectId);

    @EntityGraph(attributePaths = {"programGradeSubject"})
    @Query("SELECT t FROM Topic t WHERE t.isDeleted = false AND t.programGradeSubject.id = :subjectId AND " +
           "(:search IS NULL OR LOWER(t.title) LIKE LOWER(CONCAT('%', :search, '%')) " +
           "OR LOWER(t.code) LIKE LOWER(CONCAT('%', :search, '%'))) AND " +
           "(:status IS NULL OR t.status = :status)")
    Page<Topic> search(@Param("subjectId") Long subjectId,
                       @Param("search") String search,
                       @Param("status") TopicStatus status,
                       Pageable pageable);

    @EntityGraph(attributePaths = {"programGradeSubject"})
    List<Topic> findByProgramGradeSubjectIdAndIsDeletedFalseOrderBySortOrderAsc(Long programGradeSubjectId);

    @EntityGraph(attributePaths = {"programGradeSubject"})
    @Query("SELECT t FROM Topic t WHERE t.isDeleted = false AND " +
           "t.programGradeSubject.id = :subjectId AND t.id IN :ids ORDER BY t.sortOrder ASC")
    List<Topic> findActiveByIds(@Param("subjectId") Long subjectId, @Param("ids") List<Long> ids);

    Optional<Topic> findByProgramGradeSubjectIdAndCodeAndIsDeletedFalse(Long programGradeSubjectId, String code);

    boolean existsByProgramGradeSubjectIdAndCodeAndIsDeletedFalse(Long programGradeSubjectId, String code);

    boolean existsByProgramGradeSubjectIdAndCodeAndIdNotAndIsDeletedFalse(Long programGradeSubjectId, String code, Long excludeId);

    boolean existsByProgramGradeSubjectIdAndSortOrderAndIsDeletedFalse(Long programGradeSubjectId, Integer sortOrder);

    boolean existsByProgramGradeSubjectIdAndSortOrderAndIdNotAndIsDeletedFalse(Long programGradeSubjectId, Integer sortOrder, Long excludeId);

    long countByProgramGradeSubjectIdAndIsDeletedFalse(Long programGradeSubjectId);

    boolean existsByProgramGradeSubjectIdAndIsDeletedFalse(Long programGradeSubjectId);

    @Query("SELECT COUNT(t) > 0 FROM Topic t JOIN t.programGradeSubject pgs " +
           "WHERE t.isDeleted = false AND pgs.isDeleted = false AND pgs.programGrade.id = :programGradeId")
    boolean existsByProgramGradeIdAndIsDeletedFalse(@Param("programGradeId") Long programGradeId);

    @Query("SELECT t FROM Topic t WHERE t.programGradeSubject.id IN :programGradeSubjectIds")
    List<Topic> findByProgramGradeSubjectIdIn(@Param("programGradeSubjectIds") List<Long> programGradeSubjectIds);

    @Modifying
    @Query("DELETE FROM Topic t WHERE t.programGradeSubject.id IN :programGradeSubjectIds")
    void deleteByProgramGradeSubjectIdIn(@Param("programGradeSubjectIds") List<Long> programGradeSubjectIds);
}
