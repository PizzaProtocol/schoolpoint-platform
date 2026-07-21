package ru.ildar.schoolpoint.programs.curriculum.repository;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import ru.ildar.schoolpoint.programs.curriculum.entity.CurriculumGradeEntity;

import java.util.List;
import java.util.Optional;

public interface CurriculumGradeRepository extends JpaRepository<CurriculumGradeEntity, Long> {

    /**
     * Loads a curriculum grade with its curriculum and gradeLevel relations.
     * Use this when the full hierarchy is needed for mapping to a response DTO.
     */
    @EntityGraph(attributePaths = {"curriculum", "gradeLevel"})
    Optional<CurriculumGradeEntity> findDetailedById(Long id);

    @EntityGraph(attributePaths = {"curriculum", "gradeLevel"})
    List<CurriculumGradeEntity> findAllByCurriculumIdOrderBySortOrderAscGradeLevelLevelAsc(Long curriculumId);

    boolean existsByCurriculumIdAndGradeLevelId(Long curriculumId, Long gradeLevelId);

    @Query("SELECT MAX(c.sortOrder) FROM ProgramCurriculumGradeEntity c WHERE c.curriculum.id = :curriculumId")
    Optional<Integer> findMaxSortOrderByCurriculumId(@Param("curriculumId") Long curriculumId);

    @Modifying
    @Query("DELETE FROM ProgramCurriculumGradeEntity e WHERE e.curriculum.id = :curriculumId")
    void deleteByCurriculumId(@Param("curriculumId") Long curriculumId);
}
