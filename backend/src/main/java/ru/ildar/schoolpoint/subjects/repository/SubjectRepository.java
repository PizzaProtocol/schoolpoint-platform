package ru.ildar.schoolpoint.subjects.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import ru.ildar.schoolpoint.subject_dictionary.entity.SubjectEntity;
import ru.ildar.schoolpoint.dictionary.subjecttype.entity.SubjectTypeEntity;

import org.springframework.data.jpa.repository.Query;
import ru.ildar.schoolpoint.subject_dictionary.entity.SubjectEntity;

import java.util.List;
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

    List<SubjectEntity> findAllByLearningAreaId(Long learningAreaId);

    @Query("SELECT s.learningArea.id, COUNT(s) FROM SubjectEntity s WHERE s.learningArea IS NOT NULL GROUP BY s.learningArea.id")
    List<Object[]> countByLearningAreaId();

    @Query("SELECT COUNT(s) FROM SubjectEntity s WHERE s.learningArea IS NOT NULL")
    long countAllWithLearningArea();
}
