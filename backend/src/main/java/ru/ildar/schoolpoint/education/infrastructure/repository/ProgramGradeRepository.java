package ru.ildar.schoolpoint.education.infrastructure.repository;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.education.domain.model.ProgramGrade;
import ru.ildar.schoolpoint.education.infrastructure.projection.GradeProjection;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface ProgramGradeRepository extends JpaRepository<ProgramGrade, Long> {

    @EntityGraph(attributePaths = {"gradeLevel"})
    List<ProgramGrade> findByProgramIdAndIsDeletedFalse(Long programId);

    @EntityGraph(attributePaths = {"gradeLevel"})
    List<ProgramGrade> findByProgramIdAndIsDeletedFalseOrderBySortOrderAsc(Long programId);

    @EntityGraph(attributePaths = {"gradeLevel"})
    Optional<ProgramGrade> findByProgramIdAndGradeLevelIdAndIsDeletedFalse(Long programId, Long gradeLevelId);

    List<ProgramGrade> findByProgramId(Long programId);

    void deleteByProgramId(Long programId);

    @Modifying
    @Query("DELETE FROM ProgramGrade pg WHERE pg.program.id = :programId")
    void deleteAllByProgramId(@Param("programId") Long programId);

    @Query("SELECT COUNT(pg) FROM ProgramGrade pg WHERE pg.program.id = :programId AND pg.isDeleted = false")
    int countByProgramIdAndIsDeletedFalse(@Param("programId") Long programId);

    @Query("SELECT pg.program.id, COUNT(pg) FROM ProgramGrade pg " +
           "WHERE pg.isDeleted = false AND pg.program.id IN :programIds " +
           "GROUP BY pg.program.id")
    List<Object[]> countByProgramIdInAndIsDeletedFalse(@Param("programIds") Collection<Long> programIds);

    @Query("SELECT COALESCE(MAX(pg.sortOrder), 0) FROM ProgramGrade pg WHERE pg.program.id = :programId AND pg.isDeleted = false")
    int maxSortOrderByProgramId(@Param("programId") Long programId);

    boolean existsByGradeLevelIdAndIsDeletedFalse(Long gradeLevelId);

    int countByGradeLevelIdAndIsDeletedFalse(Long gradeLevelId);

    boolean existsByProgramIdAndIsDeletedFalse(Long programId);

    @Query("SELECT DISTINCT gl.id AS id, gl.name AS name, gl.sortOrder AS sortOrder " +
           "FROM ProgramGrade pg JOIN pg.gradeLevel gl " +
           "WHERE pg.program.id = :programId AND pg.isDeleted = false " +
           "ORDER BY gl.sortOrder ASC")
    List<GradeProjection> findDistinctGradeLevelsByProgramId(@Param("programId") Long programId);
}
