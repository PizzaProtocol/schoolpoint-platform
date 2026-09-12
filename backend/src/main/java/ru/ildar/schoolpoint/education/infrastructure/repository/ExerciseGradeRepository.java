package ru.ildar.schoolpoint.education.infrastructure.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.education.domain.model.ExerciseGrade;

import java.util.List;
import java.util.Map;

@Repository
public interface ExerciseGradeRepository extends JpaRepository<ExerciseGrade, Long> {

    List<ExerciseGrade> findByExerciseId(Long exerciseId);

    @Modifying
    @Query("DELETE FROM ExerciseGrade eg WHERE eg.exerciseId = :exerciseId AND eg.programGradeId IN :gradeIds")
    int deleteByExerciseIdAndGradeIds(@Param("exerciseId") Long exerciseId,
                                       @Param("gradeIds") List<Long> gradeIds);

    @Query("SELECT eg.programGradeId FROM ExerciseGrade eg WHERE eg.exerciseId = :exerciseId")
    List<Long> findGradeIdsByExerciseId(@Param("exerciseId") Long exerciseId);

    @Query("SELECT eg.exerciseId FROM ExerciseGrade eg WHERE eg.programGradeId = :gradeId")
    List<Long> findExerciseIdsByGradeId(@Param("gradeId") Long gradeId);

    @Query("SELECT eg.exerciseId, eg.programGradeId FROM ExerciseGrade eg WHERE eg.exerciseId IN :exerciseIds")
    List<Object[]> findGradeIdsByExerciseIds(@Param("exerciseIds") List<Long> exerciseIds);

    @Query("SELECT COUNT(eg) > 0 FROM ExerciseGrade eg WHERE eg.programGradeId = :gradeId")
    boolean existsByGradeId(@Param("gradeId") Long gradeId);

    @Query("SELECT eg.programGradeId FROM ExerciseGrade eg WHERE eg.exerciseId = :exerciseId " +
           "AND eg.programGradeId IN (SELECT pg.id FROM ProgramGrade pg WHERE pg.program.id = :programId)")
    List<Long> findGradeIdsByExerciseIdAndProgramId(@Param("exerciseId") Long exerciseId,
                                                     @Param("programId") Long programId);
}
