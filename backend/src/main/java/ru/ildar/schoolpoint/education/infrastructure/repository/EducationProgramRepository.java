package ru.ildar.schoolpoint.education.infrastructure.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.education.domain.model.Program;

import java.util.Optional;

@Repository
public interface EducationProgramRepository extends JpaRepository<Program, Long> {

    Optional<Program> findByIdAndIsDeletedFalse(Long id);

    Page<Program> findByIsDeletedFalse(Pageable pageable);

    @Query("SELECT p FROM Program p WHERE p.isDeleted = false AND " +
           "(:search IS NULL OR LOWER(p.title) LIKE LOWER(CONCAT('%', :search, '%')))")
    Page<Program> search(@Param("search") String search, Pageable pageable);
}
