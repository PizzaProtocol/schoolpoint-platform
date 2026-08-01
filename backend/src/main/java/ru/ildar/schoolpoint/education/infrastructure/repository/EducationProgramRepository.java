package ru.ildar.schoolpoint.education.infrastructure.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.education.domain.model.Program;

import java.util.List;
import java.util.Optional;

@Repository
public interface EducationProgramRepository extends JpaRepository<Program, Long> {

    @EntityGraph(attributePaths = {"educationSystem"})
    Optional<Program> findByIdAndIsDeletedFalse(Long id);

    @EntityGraph(attributePaths = {"educationSystem"})
    List<Program> findByIsDeletedFalse();

    @EntityGraph(attributePaths = {"educationSystem"})
    Page<Program> findByIsDeletedFalse(Pageable pageable);

    @EntityGraph(attributePaths = {"educationSystem"})
    Page<Program> findByEducationSystemIdAndIsDeletedFalse(Long educationSystemId, Pageable pageable);

    @EntityGraph(attributePaths = {"educationSystem"})
    @Query("SELECT p FROM Program p WHERE p.isDeleted = false AND " +
           "(:search IS NULL OR LOWER(p.title) LIKE LOWER(CONCAT('%', :search, '%')))")
    Page<Program> search(@Param("search") String search, Pageable pageable);

    boolean existsByEducationSystemIdAndIsDeletedFalse(Long educationSystemId);
}
