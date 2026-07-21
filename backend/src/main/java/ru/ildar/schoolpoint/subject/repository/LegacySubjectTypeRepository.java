package ru.ildar.schoolpoint.subject.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import ru.ildar.schoolpoint.subject.entity.SubjectTypeEntity;

import java.util.List;

public interface LegacySubjectTypeRepository extends JpaRepository<SubjectTypeEntity, Long> {
    List<SubjectTypeEntity> findAllByActiveTrueOrderBySortOrderAscIdAsc();

    boolean existsByNameIgnoreCase(String name);

    boolean existsByNameIgnoreCaseAndIdNot(String name, Long id);
}
