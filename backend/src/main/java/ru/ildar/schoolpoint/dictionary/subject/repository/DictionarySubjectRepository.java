package ru.ildar.schoolpoint.dictionary.subject.repository;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.dictionary.subject.entity.SubjectEntity;

import java.util.List;
import java.util.Optional;

@Repository
public interface DictionarySubjectRepository extends JpaRepository<SubjectEntity, Long> {
    Optional<SubjectEntity> findByIdAndIsDeletedFalse(Long id);

    @EntityGraph(attributePaths = {"subjectType", "learningArea"})
    List<SubjectEntity> findByIsDeletedFalseOrderBySortOrderAsc();

    @EntityGraph(attributePaths = {"subjectType", "learningArea"})
    List<SubjectEntity> findBySubjectTypeIdAndIsDeletedFalse(Long subjectTypeId);

    @EntityGraph(attributePaths = {"subjectType", "learningArea"})
    List<SubjectEntity> findBySubjectTypeIdAndIsDeletedFalseOrderBySortOrderAsc(Long subjectTypeId);

    @EntityGraph(attributePaths = {"subjectType", "learningArea"})
    List<SubjectEntity> findByLearningAreaIdAndIsDeletedFalse(Long learningAreaId);

    boolean existsByNameAndSubjectTypeIdAndIsDeletedFalse(String name, Long subjectTypeId);
    boolean existsByNameAndSubjectTypeIdAndIdNotAndIsDeletedFalse(String name, Long subjectTypeId, Long id);
}
