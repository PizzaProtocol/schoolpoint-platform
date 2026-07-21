package ru.ildar.schoolpoint.subject.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import ru.ildar.schoolpoint.subject.entity.SubjectDictionaryEntity;
import ru.ildar.schoolpoint.subject.entity.SubjectTypeEntity;

import java.util.Optional;

public interface LegacySubjectDictionaryRepository extends JpaRepository<SubjectDictionaryEntity, Long> {

    Optional<SubjectDictionaryEntity> findByNameIgnoreCaseAndType(String name, SubjectTypeEntity type);

    Page<SubjectDictionaryEntity> findByNameContainingIgnoreCase(String name, Pageable pageable);

    Optional<SubjectDictionaryEntity> findByNameAndType(String name, SubjectTypeEntity type);
}
