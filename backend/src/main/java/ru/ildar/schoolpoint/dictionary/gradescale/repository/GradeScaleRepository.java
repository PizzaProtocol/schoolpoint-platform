package ru.ildar.schoolpoint.dictionary.gradescale.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import ru.ildar.schoolpoint.dictionary.gradescale.entity.GradeScaleEntity;

public interface GradeScaleRepository extends JpaRepository<GradeScaleEntity, Long> {
    GradeScaleEntity findFirstByActiveTrue();
    boolean existsByCode(String code);
    long countByActiveTrue();
}
