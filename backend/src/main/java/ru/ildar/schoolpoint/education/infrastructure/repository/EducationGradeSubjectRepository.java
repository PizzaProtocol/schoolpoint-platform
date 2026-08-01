package ru.ildar.schoolpoint.education.infrastructure.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.education.domain.model.GradeSubject;
import ru.ildar.schoolpoint.education.infrastructure.projection.GradeProjection;
import ru.ildar.schoolpoint.education.infrastructure.projection.SubjectProjection;

import java.util.List;
import java.util.Optional;

@Repository
public interface EducationGradeSubjectRepository extends JpaRepository<GradeSubject, Long> {

    @EntityGraph(attributePaths = {"program", "subject", "grade"})
    Optional<GradeSubject> findByIdAndIsDeletedFalse(Long id);

    @EntityGraph(attributePaths = {"program", "subject", "grade"})
    Page<GradeSubject> findByIsDeletedFalse(Pageable pageable);

    @Query(value = "SELECT gs FROM GradeSubject gs JOIN FETCH gs.program JOIN FETCH gs.subject JOIN FETCH gs.grade WHERE gs.isDeleted = false AND " +
           "(:search IS NULL OR LOCATE(CAST(:search AS text), LOWER(gs.title)) > 0 " +
           "OR LOCATE(CAST(:search AS text), LOWER(gs.code)) > 0 " +
           "OR LOCATE(CAST(:search AS text), LOWER(gs.program.title)) > 0 " +
           "OR LOCATE(CAST(:search AS text), LOWER(gs.subject.name)) > 0 " +
           "OR LOCATE(CAST(:search AS text), LOWER(gs.grade.name)) > 0)",
           countQuery = "SELECT COUNT(gs) FROM GradeSubject gs WHERE gs.isDeleted = false AND " +
           "(:search IS NULL OR LOCATE(CAST(:search AS text), LOWER(gs.title)) > 0 " +
           "OR LOCATE(CAST(:search AS text), LOWER(gs.code)) > 0 " +
           "OR LOCATE(CAST(:search AS text), LOWER(gs.program.title)) > 0 " +
           "OR LOCATE(CAST(:search AS text), LOWER(gs.subject.name)) > 0 " +
           "OR LOCATE(CAST(:search AS text), LOWER(gs.grade.name)) > 0)")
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

    boolean existsByProgramIdAndIsDeletedFalse(Long programId);

    @Query("SELECT COUNT(gs) > 0 FROM GradeSubject gs WHERE gs.program.id = :programId AND gs.subject.id = :subjectId AND gs.grade.id = :gradeId AND gs.isDeleted = false")
    boolean existsByProgramIdAndSubjectIdAndGradeIdAndIsDeletedFalse(@Param("programId") Long programId, @Param("subjectId") Long subjectId, @Param("gradeId") Long gradeId);

    @Query("SELECT DISTINCT s.id AS id, s.name AS name, s.sortOrder AS sortOrder FROM GradeSubject gs JOIN gs.subject s WHERE gs.program.id = :programId AND gs.isDeleted = false ORDER BY s.sortOrder ASC, s.name ASC")
    List<SubjectProjection> findDistinctSubjectsByProgramId(@Param("programId") Long programId);

    @Query("SELECT DISTINCT g.id AS id, g.name AS name, g.sortOrder AS sortOrder FROM GradeSubject gs JOIN gs.grade g WHERE gs.program.id = :programId AND gs.subject.id = :subjectId AND gs.isDeleted = false ORDER BY g.sortOrder ASC")
    List<GradeProjection> findDistinctGradesByProgramIdAndSubjectId(@Param("programId") Long programId, @Param("subjectId") Long subjectId);

    @Query("SELECT DISTINCT g.id AS id, g.name AS name, g.sortOrder AS sortOrder FROM GradeSubject gs JOIN gs.grade g WHERE gs.program.id = :programId AND gs.isDeleted = false ORDER BY g.sortOrder ASC")
    List<GradeProjection> findDistinctGradesByProgramId(@Param("programId") Long programId);

    @Query("SELECT DISTINCT s.id AS id, s.name AS name, s.sortOrder AS sortOrder FROM GradeSubject gs JOIN gs.subject s WHERE gs.program.id = :programId AND gs.grade.id = :gradeId AND gs.isDeleted = false ORDER BY s.sortOrder ASC, s.name ASC")
    List<SubjectProjection> findDistinctSubjectsByProgramIdAndGradeId(@Param("programId") Long programId, @Param("gradeId") Long gradeId);
}
