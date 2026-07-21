package ru.ildar.schoolpoint.programs.curriculum.repository;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import ru.ildar.schoolpoint.programs.curriculum.entity.CurriculumTopicEntity;

import java.util.List;
import java.util.Optional;

public interface CurriculumTopicRepository extends JpaRepository<CurriculumTopicEntity, Long> {

    @EntityGraph(attributePaths = {"curriculumGradeSubject"})
    Optional<CurriculumTopicEntity> findDetailedById(Long id);

    @EntityGraph(attributePaths = {"curriculumGradeSubject"})
    List<CurriculumTopicEntity> findByCurriculumGradeSubjectIdOrderBySortOrderAscIdAsc(
            Long curriculumGradeSubjectId);

    boolean existsByCurriculumGradeSubjectIdAndNameIgnoreCase(
            Long curriculumGradeSubjectId, String name);

    boolean existsByCurriculumGradeSubjectIdAndNameIgnoreCaseAndIdNot(
            Long curriculumGradeSubjectId, String name, Long id);

    @Query("SELECT MAX(t.sortOrder) FROM ProgramCurriculumTopicEntity t WHERE t.curriculumGradeSubject.id = :parentId")
    Optional<Integer> findMaxSortOrderByCurriculumGradeSubjectId(@Param("parentId") Long parentId);
}
