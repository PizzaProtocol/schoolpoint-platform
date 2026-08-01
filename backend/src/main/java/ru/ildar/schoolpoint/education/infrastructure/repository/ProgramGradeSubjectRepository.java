package ru.ildar.schoolpoint.education.infrastructure.repository;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;
import ru.ildar.schoolpoint.education.infrastructure.projection.GradeProjection;
import ru.ildar.schoolpoint.education.infrastructure.projection.SubjectProjection;

import java.util.List;
import java.util.Optional;

@Repository
public interface ProgramGradeSubjectRepository extends JpaRepository<ProgramGradeSubject, Long> {

    @EntityGraph(attributePaths = {"programGrade.gradeLevel", "subject"})
    Optional<ProgramGradeSubject> findByIdAndIsDeletedFalse(Long id);

    @EntityGraph(attributePaths = {"programGrade.gradeLevel", "subject"})
    List<ProgramGradeSubject> findByProgramGradeIdAndIsDeletedFalse(Long programGradeId);

    @Query("SELECT pgs FROM ProgramGradeSubject pgs " +
           "JOIN FETCH pgs.programGrade pg " +
           "JOIN FETCH pg.gradeLevel " +
           "JOIN FETCH pgs.subject " +
           "WHERE pg.program.id = :programId AND pgs.isDeleted = false AND pg.isDeleted = false")
    List<ProgramGradeSubject> findByProgramId(@Param("programId") Long programId);

    @Query("SELECT COUNT(pgs) FROM ProgramGradeSubject pgs " +
           "JOIN pgs.programGrade pg " +
           "WHERE pg.program.id = :programId AND pgs.isDeleted = false AND pg.isDeleted = false")
    int countByProgramId(@Param("programId") Long programId);

    boolean existsByProgramGradeIdAndSubjectIdAndIsDeletedFalse(Long programGradeId, Long subjectId);

    @Query("SELECT COUNT(pgs) > 0 FROM ProgramGradeSubject pgs " +
           "WHERE pgs.programGrade.id = :programGradeId AND pgs.isDeleted = false")
    boolean existsByProgramGradeIdAndIsDeletedFalse(@Param("programGradeId") Long programGradeId);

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
}
