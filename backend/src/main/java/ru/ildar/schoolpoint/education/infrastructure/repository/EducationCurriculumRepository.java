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

    @EntityGraph("Curriculum.withProgramGradeSubject")
    Optional<Curriculum> findByIdAndIsDeletedFalse(Long id);

    @EntityGraph("Curriculum.withProgramGradeSubject")
    Page<Curriculum> findByIsDeletedFalse(Pageable pageable);

    @EntityGraph("Curriculum.withProgramGradeSubject")
    Page<Curriculum> findByProgramGradeSubjectIdAndIsDeletedFalse(Long programGradeSubjectId, Pageable pageable);

    @EntityGraph("Curriculum.withProgramGradeSubject")
    @Query("SELECT c FROM Curriculum c JOIN c.programGradeSubject pgs " +
           "WHERE c.isDeleted = false AND pgs.isDeleted = false AND pgs.programGrade.isDeleted = false " +
           "AND pgs.programGrade.program.id = :programId")
    Page<Curriculum> findByProgramId(@Param("programId") Long programId, Pageable pageable);

    @Query("SELECT COUNT(c) > 0 FROM Curriculum c " +
           "WHERE c.programGradeSubject.id = :programGradeSubjectId AND c.isDeleted = false")
    boolean existsByProgramGradeSubjectIdAndIsDeletedFalse(@Param("programGradeSubjectId") Long programGradeSubjectId);

    @EntityGraph("Curriculum.withProgramGradeSubject")
    @Query("SELECT c FROM Curriculum c JOIN c.programGradeSubject pgs WHERE c.isDeleted = false AND " +
           "(:search IS NULL OR LOWER(c.title) LIKE LOWER(CONCAT('%', :search, '%')))")
    Page<Curriculum> search(@Param("search") String search, Pageable pageable);

    @Query("SELECT COUNT(c) FROM Curriculum c JOIN c.programGradeSubject pgs " +
           "WHERE c.isDeleted = false AND c.status = :status AND pgs.isDeleted = false AND pgs.programGrade.isDeleted = false " +
           "AND pgs.programGrade.program.id = :programId")
    long countByProgramIdAndStatus(@Param("programId") Long programId, @Param("status") CurriculumStatus status);
}
