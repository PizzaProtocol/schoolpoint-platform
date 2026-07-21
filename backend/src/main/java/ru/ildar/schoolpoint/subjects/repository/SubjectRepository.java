package ru.ildar.schoolpoint.subjects.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import ru.ildar.schoolpoint.subject_dictionary.entity.SubjectEntity;
import ru.ildar.schoolpoint.dictionary.subjecttype.entity.SubjectTypeEntity;

import java.util.Optional;

public interface SubjectRepository extends JpaRepository<SubjectEntity, Long> {

    Optional<SubjectEntity> findByNameIgnoreCaseAndType(String name, SubjectTypeEntity type);

    boolean existsByNameIgnoreCaseAndType(String name, SubjectTypeEntity type);

    @Override
    @EntityGraph("SubjectEntity.withDetails")
    Page<SubjectEntity> findAll(Pageable pageable);

    @EntityGraph("SubjectEntity.withDetails")
    Page<SubjectEntity> findByNameContainingIgnoreCase(String name, Pageable pageable);

    @EntityGraph("SubjectEntity.withDetails")
    Page<SubjectEntity> findByLearningAreaId(Long learningAreaId, Pageable pageable);

    @EntityGraph("SubjectEntity.withDetails")
    Optional<SubjectEntity> findById(Long id);
}
