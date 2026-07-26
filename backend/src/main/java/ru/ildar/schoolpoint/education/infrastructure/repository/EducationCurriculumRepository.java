package ru.ildar.schoolpoint.education.infrastructure.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.education.domain.model.Curriculum;
import ru.ildar.schoolpoint.education.domain.model.CurriculumStatus;

import java.util.Optional;

@Repository
public interface EducationCurriculumRepository extends JpaRepository<Curriculum, Long> {

    @EntityGraph("Curriculum.withGradeSubject")
    Optional<Curriculum> findByIdAndIsDeletedFalse(Long id);

    @EntityGraph("Curriculum.withGradeSubject")
    Page<Curriculum> findByIsDeletedFalse(Pageable pageable);

    @EntityGraph("Curriculum.withGradeSubject")
    Page<Curriculum> findByGradeSubjectIdAndIsDeletedFalse(Long gradeSubjectId, Pageable pageable);

    @EntityGraph("Curriculum.withGradeSubject")
    @Query("SELECT c FROM Curriculum c JOIN c.gradeSubject gs WHERE c.isDeleted = false AND gs.program.id = :programId")
    Page<Curriculum> findByProgramId(@Param("programId") Long programId, Pageable pageable);

    @EntityGraph("Curriculum.withGradeSubject")
    @Query("SELECT c FROM Curriculum c JOIN c.gradeSubject gs WHERE c.isDeleted = false AND " +
           "(:search IS NULL OR LOWER(c.title) LIKE LOWER(CONCAT('%', :search, '%')))")
    Page<Curriculum> search(@Param("search") String search, Pageable pageable);

    @Query("SELECT COUNT(c) FROM Curriculum c JOIN c.gradeSubject gs " +
           "WHERE c.isDeleted = false AND c.status = :status AND gs.program.id = :programId")
    long countByProgramIdAndStatus(@Param("programId") Long programId, @Param("status") CurriculumStatus status);
}
