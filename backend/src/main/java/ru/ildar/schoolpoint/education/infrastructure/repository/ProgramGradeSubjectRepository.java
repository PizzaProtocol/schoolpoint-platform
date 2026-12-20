package ru.ildar.schoolpoint.education.infrastructure.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;
import ru.ildar.schoolpoint.education.infrastructure.projection.GradeProjection;
import ru.ildar.schoolpoint.education.infrastructure.projection.SubjectProjection;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface ProgramGradeSubjectRepository extends JpaRepository<ProgramGradeSubject, Long> {

    @EntityGraph(attributePaths = {"programGrade.gradeLevel", "subject"})
    Optional<ProgramGradeSubject> findByIdAndIsDeletedFalse(Long id);

    @EntityGraph(attributePaths = {"programGrade.gradeLevel", "subject"})
    List<ProgramGradeSubject> findByProgramGradeIdAndIsDeletedFalse(Long programGradeId);

    @EntityGraph(attributePaths = {"programGrade.gradeLevel", "subject"})
    List<ProgramGradeSubject> findByProgramGradeIdAndIsDeletedFalseOrderBySortOrderAsc(Long programGradeId);

    @Query(value = "SELECT pgs FROM ProgramGradeSubject pgs " +
           "JOIN FETCH pgs.programGrade pg " +
           "JOIN FETCH pg.program " +
           "JOIN FETCH pg.gradeLevel gl " +
           "JOIN FETCH pgs.subject s " +
           "WHERE pgs.isDeleted = false AND pg.isDeleted = false AND gl.isDeleted = false " +
           "AND (:programId IS NULL OR pg.program.id = :programId) " +
           "AND (:programGradeId IS NULL OR pgs.programGrade.id = :programGradeId) " +
           "AND (:gradeLevelId IS NULL OR pg.gradeLevel.id = :gradeLevelId) " +
           "AND (:subjectId IS NULL OR s.id = :subjectId) " +
           "AND (:isActive IS NULL OR pgs.isActive = :isActive) " +
           "ORDER BY gl.sortOrder ASC, pgs.sortOrder ASC, s.name ASC",
           countQuery = "SELECT COUNT(pgs) FROM ProgramGradeSubject pgs " +
           "JOIN pgs.programGrade pg JOIN pg.gradeLevel gl JOIN pgs.subject s " +
           "WHERE pgs.isDeleted = false AND pg.isDeleted = false AND gl.isDeleted = false " +
           "AND (:programId IS NULL OR pg.program.id = :programId) " +
           "AND (:programGradeId IS NULL OR pgs.programGrade.id = :programGradeId) " +
           "AND (:gradeLevelId IS NULL OR pg.gradeLevel.id = :gradeLevelId) " +
           "AND (:subjectId IS NULL OR s.id = :subjectId) " +
           "AND (:isActive IS NULL OR pgs.isActive = :isActive)")
    Page<ProgramGradeSubject> search(
            @Param("programId") Long programId,
            @Param("programGradeId") Long programGradeId,
            @Param("gradeLevelId") Long gradeLevelId,
            @Param("subjectId") Long subjectId,
            @Param("isActive") Boolean isActive,
            Pageable pageable);

    @Query("SELECT pgs FROM ProgramGradeSubject pgs " +
           "JOIN FETCH pgs.programGrade pg " +
           "JOIN FETCH pg.gradeLevel " +
           "JOIN FETCH pgs.subject " +
           "WHERE pg.program.id = :programId AND pgs.isDeleted = false AND pg.isDeleted = false")
    List<ProgramGradeSubject> findByProgramId(@Param("programId") Long programId);

    @Query("SELECT pgs FROM ProgramGradeSubject pgs " +
           "JOIN FETCH pgs.programGrade pg " +
           "JOIN FETCH pg.gradeLevel gl " +
           "JOIN FETCH pgs.subject " +
           "WHERE pg.program.id = :programId AND pgs.isDeleted = false AND pg.isDeleted = false " +
           "ORDER BY gl.sortOrder ASC, pgs.sortOrder ASC, pgs.id ASC")
    List<ProgramGradeSubject> findByProgramIdOrdered(@Param("programId") Long programId);

    @Query("SELECT pgs FROM ProgramGradeSubject pgs " +
           "JOIN FETCH pgs.programGrade pg " +
           "JOIN FETCH pg.gradeLevel gl " +
           "JOIN FETCH pgs.subject s " +
           "WHERE pg.program.id = :programId AND pg.gradeLevel.id = :gradeLevelId " +
           "AND pgs.isDeleted = false AND pg.isDeleted = false AND s.id = :subjectId")
    Optional<ProgramGradeSubject> findByProgramIdAndGradeLevelIdAndSubjectId(
            @Param("programId") Long programId,
            @Param("gradeLevelId") Long gradeLevelId,
            @Param("subjectId") Long subjectId);

    @Query("SELECT COUNT(pgs) FROM ProgramGradeSubject pgs " +
           "JOIN pgs.programGrade pg " +
           "WHERE pg.program.id = :programId AND pgs.isDeleted = false AND pg.isDeleted = false")
    int countByProgramId(@Param("programId") Long programId);

    @Query("SELECT pgs.programGrade.program.id, COUNT(pgs) FROM ProgramGradeSubject pgs " +
           "WHERE pgs.programGrade.program.id IN :programIds " +
           "AND pgs.isDeleted = false AND pgs.programGrade.isDeleted = false " +
           "GROUP BY pgs.programGrade.program.id")
    List<Object[]> countByProgramIdIn(@Param("programIds") Collection<Long> programIds);

    boolean existsByProgramGradeIdAndSubjectIdAndIsDeletedFalse(Long programGradeId, Long subjectId);

    @Query("SELECT COUNT(pgs) > 0 FROM ProgramGradeSubject pgs " +
           "WHERE pgs.programGrade.id = :programGradeId AND pgs.isDeleted = false")
    boolean existsByProgramGradeIdAndIsDeletedFalse(@Param("programGradeId") Long programGradeId);

    @Query("SELECT COALESCE(MAX(pgs.sortOrder), 0) FROM ProgramGradeSubject pgs " +
           "WHERE pgs.programGrade.id = :programGradeId AND pgs.isDeleted = false")
    int maxSortOrderByProgramGradeId(@Param("programGradeId") Long programGradeId);

    @Query("SELECT COUNT(pgs) > 0 FROM ProgramGradeSubject pgs " +
           "WHERE pgs.programGrade.program.id = :programId AND pgs.isDeleted = false AND pgs.programGrade.isDeleted = false")
    boolean existsByProgramIdAndIsDeletedFalse(@Param("programId") Long programId);

    @Query("SELECT COUNT(pgs) > 0 FROM ProgramGradeSubject pgs " +
           "WHERE pgs.programGrade.program.id = :programId AND pgs.subject.id = :subjectId " +
           "AND pgs.programGrade.gradeLevel.id = :gradeLevelId AND pgs.isDeleted = false AND pgs.programGrade.isDeleted = false")
    boolean existsByProgramIdAndSubjectIdAndGradeLevelIdAndIsDeletedFalse(@Param("programId") Long programId,
                                                                          @Param("subjectId") Long subjectId,
                                                                          @Param("gradeLevelId") Long gradeLevelId);

    @Query("SELECT COUNT(DISTINCT pgs.subject.id) FROM ProgramGradeSubject pgs " +
           "WHERE pgs.programGrade.gradeLevel.id = :gradeLevelId AND pgs.isDeleted = false " +
           "AND pgs.programGrade.isDeleted = false")
    int countDistinctSubjectsByGradeLevelId(@Param("gradeLevelId") Long gradeLevelId);

    @Query("SELECT DISTINCT s.id AS id, s.name AS name, s.sortOrder AS sortOrder FROM ProgramGradeSubject pgs JOIN pgs.subject s " +
           "WHERE pgs.programGrade.program.id = :programId AND pgs.isDeleted = false AND pgs.programGrade.isDeleted = false " +
           "ORDER BY s.sortOrder ASC, s.name ASC")
    List<SubjectProjection> findDistinctSubjectsByProgramId(@Param("programId") Long programId);

    @Query("SELECT DISTINCT gl.id AS id, gl.name AS name, gl.sortOrder AS sortOrder FROM ProgramGradeSubject pgs JOIN pgs.programGrade pg JOIN pg.gradeLevel gl " +
           "WHERE pg.program.id = :programId AND pgs.subject.id = :subjectId AND pgs.isDeleted = false AND pg.isDeleted = false " +
           "ORDER BY gl.sortOrder ASC")
    List<GradeProjection> findDistinctGradesByProgramIdAndSubjectId(@Param("programId") Long programId, @Param("subjectId") Long subjectId);

    @Query("SELECT DISTINCT gl.id AS id, gl.name AS name, gl.sortOrder AS sortOrder FROM ProgramGradeSubject pgs JOIN pgs.programGrade pg JOIN pg.gradeLevel gl " +
           "WHERE pg.program.id = :programId AND pgs.isDeleted = false AND pg.isDeleted = false " +
           "ORDER BY gl.sortOrder ASC")
    List<GradeProjection> findDistinctGradesByProgramId(@Param("programId") Long programId);

    @Query("SELECT DISTINCT s.id AS id, s.name AS name, s.sortOrder AS sortOrder FROM ProgramGradeSubject pgs JOIN pgs.subject s " +
           "WHERE pgs.programGrade.program.id = :programId AND pgs.programGrade.gradeLevel.id = :gradeId " +
           "AND pgs.isDeleted = false AND pgs.programGrade.isDeleted = false " +
           "ORDER BY s.sortOrder ASC, s.name ASC")
    List<SubjectProjection> findDistinctSubjectsByProgramIdAndGradeId(@Param("programId") Long programId, @Param("gradeId") Long gradeId);

    @Query("SELECT pgs.programGrade.id, pgs.subject.id FROM ProgramGradeSubject pgs " +
           "WHERE pgs.programGrade.id IN :programGradeIds AND pgs.isDeleted = false AND pgs.programGrade.isDeleted = false")
    List<Object[]> findExistingSubjectIdsByProgramGradeIds(@Param("programGradeIds") List<Long> programGradeIds);

    @Query("SELECT pgs FROM ProgramGradeSubject pgs WHERE pgs.programGrade.id IN :programGradeIds")
    List<ProgramGradeSubject> findByProgramGradeIdIn(@Param("programGradeIds") List<Long> programGradeIds);

    @Modifying
    @Query("DELETE FROM ProgramGradeSubject pgs WHERE pgs.programGrade.id IN :programGradeIds")
    void deleteByProgramGradeIdIn(@Param("programGradeIds") List<Long> programGradeIds);
}
