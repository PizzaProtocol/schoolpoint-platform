package ru.ildar.schoolpoint.dictionary.classtemplate.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import ru.ildar.schoolpoint.dictionary.classtemplate.entity.ClassTemplateEntity;

import java.util.List;
import java.util.Optional;

public interface ClassTemplateRepository extends JpaRepository<ClassTemplateEntity, Long> {

    // ========================================================================
    // JOIN FETCH variants — N+1 proof. All service methods use these.
    // ========================================================================

    @Query("""
            SELECT ct
            FROM ClassTemplateEntity ct
            JOIN FETCH ct.gradeLevel
            JOIN FETCH ct.classLetter
            ORDER BY ct.gradeLevel.sortOrder, ct.classLetter.sortOrder, ct.classLetter.name
            """)
    List<ClassTemplateEntity> findAllWithReferences();

    @Query("""
            SELECT ct
            FROM ClassTemplateEntity ct
            JOIN FETCH ct.gradeLevel
            JOIN FETCH ct.classLetter
            WHERE ct.active = true
            ORDER BY ct.gradeLevel.sortOrder, ct.classLetter.sortOrder, ct.classLetter.name
            """)
    List<ClassTemplateEntity> findAllActiveWithReferences();

    @Query("""
            SELECT ct
            FROM ClassTemplateEntity ct
            JOIN FETCH ct.gradeLevel
            JOIN FETCH ct.classLetter
            WHERE ct.active = false
            ORDER BY ct.gradeLevel.sortOrder, ct.classLetter.sortOrder, ct.classLetter.name
            """)
    List<ClassTemplateEntity> findAllInactiveWithReferences();

    @Query("""
            SELECT ct
            FROM ClassTemplateEntity ct
            JOIN FETCH ct.gradeLevel
            JOIN FETCH ct.classLetter
            WHERE ct.id = :id
            """)
    Optional<ClassTemplateEntity> findByIdWithReferences(@Param("id") Long id);

    @Query("""
            SELECT ct
            FROM ClassTemplateEntity ct
            JOIN FETCH ct.gradeLevel
            JOIN FETCH ct.classLetter
            WHERE ct.gradeLevel.id = :gradeLevelId
              AND ct.classLetter.id = :classLetterId
            """)
    Optional<ClassTemplateEntity> findByIdsWithReferences(
            @Param("gradeLevelId") Long gradeLevelId,
            @Param("classLetterId") Long classLetterId
    );
}
