package ru.ildar.schoolpoint.education.infrastructure.repository;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.education.domain.model.ProgramGrade;

import java.util.List;
import java.util.Optional;

@Repository
public interface ProgramGradeRepository extends JpaRepository<ProgramGrade, Long> {

    @EntityGraph(attributePaths = {"gradeLevel"})
    List<ProgramGrade> findByProgramIdAndIsDeletedFalse(Long programId);

    @EntityGraph(attributePaths = {"gradeLevel"})
    Optional<ProgramGrade> findByProgramIdAndGradeLevelIdAndIsDeletedFalse(Long programId, Long gradeLevelId);

    List<ProgramGrade> findByProgramId(Long programId);

    void deleteByProgramId(Long programId);

    int countByProgramIdAndIsDeletedFalse(Long programId);

    boolean existsByGradeLevelIdAndIsDeletedFalse(Long gradeLevelId);

    int countByGradeLevelIdAndIsDeletedFalse(Long gradeLevelId);

    boolean existsByProgramIdAndIsDeletedFalse(Long programId);
}
