package ru.ildar.schoolpoint.programs.curriculum.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import ru.ildar.schoolpoint.programs.curriculum.entity.CurriculumEntity;

import java.util.List;
import java.util.Optional;

public interface ProgramCurriculumRepository extends JpaRepository<CurriculumEntity, Long> {

    @EntityGraph(attributePaths = "program")
    Optional<CurriculumEntity> findById(Long id);

    @EntityGraph(attributePaths = "program")
    Page<CurriculumEntity> findAll(Pageable pageable);

    @EntityGraph(attributePaths = "program")
    List<CurriculumEntity> findByProgramIdOrderBySortOrderAsc(Long programId);

    boolean existsByProgramIdAndCode(Long programId, String code);

    boolean existsByProgramIdAndName(Long programId, String name);

    @Query("SELECT MAX(c.sortOrder) FROM ProgramCurriculumEntity c WHERE c.program.id = :programId")
    Optional<Integer> findMaxSortOrderByProgramId(@Param("programId") Long programId);
}
