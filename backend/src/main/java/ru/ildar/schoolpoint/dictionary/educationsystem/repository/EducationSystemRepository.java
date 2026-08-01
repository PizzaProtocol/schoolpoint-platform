package ru.ildar.schoolpoint.dictionary.educationsystem.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import ru.ildar.schoolpoint.dictionary.educationsystem.entity.EducationSystemEntity;

import java.util.List;
import java.util.Optional;

public interface EducationSystemRepository extends JpaRepository<EducationSystemEntity, Long> {

    Optional<EducationSystemEntity> findByCode(String code);

    Optional<EducationSystemEntity> findByCodeAndIsActiveTrue(String code);

    Optional<EducationSystemEntity> findByIdAndIsDeletedFalse(Long id);

    Optional<EducationSystemEntity> findByCodeAndIsActiveTrueAndIsDeletedFalse(String code);

    List<EducationSystemEntity> findByIsActiveTrueOrderByNameAsc();

    List<EducationSystemEntity> findByIsActiveTrueAndIsDeletedFalseOrderByNameAsc();

    boolean existsByCode(String code);
}
