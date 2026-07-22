package ru.ildar.schoolpoint.subjects.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import ru.ildar.schoolpoint.dictionary.subjecttype.entity.SubjectTypeEntity;

import java.util.List;

public interface SubjectTypeRepository extends JpaRepository<SubjectTypeEntity, Long> {
    List<SubjectTypeEntity> findAllByActiveTrueOrderBySortOrderAscIdAsc();

    List<SubjectTypeEntity> findByEducationSystemIdAndActiveTrueOrderBySortOrderAscIdAsc(Long educationSystemId);

    boolean existsByCode(String code);

    boolean existsByNameIgnoreCase(String name);

    boolean existsByNameIgnoreCaseAndIdNot(String name, Long id);
}
