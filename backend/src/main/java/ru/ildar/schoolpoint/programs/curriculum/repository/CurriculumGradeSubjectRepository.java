package ru.ildar.schoolpoint.programs.curriculum.repository;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import ru.ildar.schoolpoint.programs.curriculum.entity.CurriculumGradeSubjectEntity;

import java.util.List;
import java.util.Optional;

public interface CurriculumGradeSubjectRepository
        extends JpaRepository<CurriculumGradeSubjectEntity, Long> {

    @EntityGraph(attributePaths = {"curriculumGrade", "subject"})
    Optional<CurriculumGradeSubjectEntity> findDetailedById(Long id);

    @EntityGraph(attributePaths = {"curriculumGrade", "subject"})
    List<CurriculumGradeSubjectEntity> findByCurriculumGradeIdOrderBySortOrderAsc(
            Long curriculumGradeId);

    boolean existsByCurriculumGradeIdAndSubjectId(
            Long curriculumGradeId, Long subjectId);

    @Query("SELECT MAX(c.sortOrder) FROM ProgramCurriculumGradeSubjectEntity c WHERE c.curriculumGrade.id = :curriculumGradeId")
    Optional<Integer> findMaxSortOrderByCurriculumGradeId(@Param("curriculumGradeId") Long curriculumGradeId);

    @Modifying
    @Query("DELETE FROM ProgramCurriculumGradeSubjectEntity e WHERE e.curriculumGrade.id = :curriculumGradeId")
    void deleteByCurriculumGradeId(@Param("curriculumGradeId") Long curriculumGradeId);

    @Modifying
    @Query("DELETE FROM ProgramCurriculumGradeSubjectEntity e WHERE e.curriculumGrade.curriculum.id = :curriculumId")
    void deleteByCurriculumId(@Param("curriculumId") Long curriculumId);
}
