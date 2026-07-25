package ru.ildar.schoolpoint.education.infrastructure.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.education.domain.model.GradeSubject;

import java.util.List;
import java.util.Optional;

@Repository
public interface EducationGradeSubjectRepository extends JpaRepository<GradeSubject, Long> {

    @EntityGraph(attributePaths = {"program", "subject", "grade", "curricula"})
    Optional<GradeSubject> findByIdAndIsDeletedFalse(Long id);

    @EntityGraph(attributePaths = {"program", "subject", "grade"})
    Page<GradeSubject> findByIsDeletedFalse(Pageable pageable);

    @EntityGraph(attributePaths = {"program", "subject", "grade"})
    @Query("SELECT gs FROM GradeSubject gs WHERE gs.isDeleted = false AND " +
           "(:search IS NULL OR LOWER(gs.title) LIKE LOWER(CONCAT('%', :search, '%')))")
    Page<GradeSubject> search(@Param("search") String search, Pageable pageable);

    @EntityGraph(attributePaths = {"program", "subject", "grade"})
    Page<GradeSubject> findByProgramIdAndIsDeletedFalse(Long programId, Pageable pageable);

    @EntityGraph(attributePaths = {"program", "subject", "grade"})
    Page<GradeSubject> findBySubjectIdAndIsDeletedFalse(Long subjectId, Pageable pageable);

    @EntityGraph(attributePaths = {"program", "subject", "grade"})
    Page<GradeSubject> findByGradeIdAndIsDeletedFalse(Long gradeId, Pageable pageable);

    @EntityGraph(attributePaths = {"program", "subject", "grade"})
    List<GradeSubject> findByProgramIdAndIsDeletedFalseOrderBySortOrderAsc(Long programId);

    boolean existsByProgramIdAndCodeAndIsDeletedFalse(Long programId, String code);

    boolean existsByProgramIdAndCodeAndIdNotAndIsDeletedFalse(Long programId, String code, Long excludeId);

    boolean existsBySubjectIdAndGradeIdAndIsDeletedFalse(Long subjectId, Long gradeId);

    boolean existsBySubjectIdAndGradeIdAndIdNotAndIsDeletedFalse(Long subjectId, Long gradeId, Long excludeId);
}
