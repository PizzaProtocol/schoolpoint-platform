package ru.ildar.schoolpoint.education.infrastructure.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.education.domain.model.Topic;

import java.util.List;
import java.util.Optional;

@Repository
public interface EducationTopicRepository extends JpaRepository<Topic, Long> {

    @EntityGraph(attributePaths = {"gradeSubject"})
    Optional<Topic> findByIdAndIsDeletedFalse(Long id);

    @EntityGraph(attributePaths = {"gradeSubject"})
    Page<Topic> findByIsDeletedFalse(Pageable pageable);

    @EntityGraph(attributePaths = {"gradeSubject"})
    @Query("SELECT t FROM Topic t WHERE t.isDeleted = false AND " +
           "(:search IS NULL OR LOWER(t.title) LIKE LOWER(CONCAT('%', :search, '%')))")
    Page<Topic> search(@Param("search") String search, Pageable pageable);

    @EntityGraph(attributePaths = {"gradeSubject"})
    Page<Topic> findByGradeSubjectIdAndIsDeletedFalse(Long gradeSubjectId, Pageable pageable);

    @EntityGraph(attributePaths = {"gradeSubject"})
    List<Topic> findByGradeSubjectIdAndIsDeletedFalseOrderBySortOrderAsc(Long gradeSubjectId);

    boolean existsByGradeSubjectIdAndCodeAndIsDeletedFalse(Long gradeSubjectId, String code);

    boolean existsByGradeSubjectIdAndCodeAndIdNotAndIsDeletedFalse(Long gradeSubjectId, String code, Long excludeId);
}
