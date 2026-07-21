package ru.ildar.schoolpoint.dictionary.learningarea.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import ru.ildar.schoolpoint.dictionary.learningarea.entity.LearningAreaEntity;

import java.util.List;
import java.util.Optional;

public interface LearningAreaRepository extends JpaRepository<LearningAreaEntity, Long> {

    List<LearningAreaEntity> findAllByIsActiveTrueOrderBySortOrderAscIdAsc();

    Optional<LearningAreaEntity> findByCode(String code);

    boolean existsByCode(String code);

    long countByIsDeletedFalseAndIsActiveTrue();

    // ── Statistics ────────────────────────────────────────────────────────

    @Query("SELECT COUNT(la) FROM DictionaryLearningAreaEntity la WHERE la.isDeleted = false")
    long countTotal();

    @Query("SELECT COUNT(la) FROM DictionaryLearningAreaEntity la WHERE la.isDeleted = false AND la.isActive = false")
    long countInactive();

    @Query("SELECT s.learningArea.id, COUNT(s) FROM DictionarySubjectEntity s WHERE s.isDeleted = false AND s.learningArea IS NOT NULL GROUP BY s.learningArea.id")
    List<Object[]> countDictionarySubjectsByLearningArea();

    @Query("SELECT s.learningArea.id, COUNT(s) FROM SubjectEntity s WHERE s.learningArea IS NOT NULL GROUP BY s.learningArea.id")
    List<Object[]> countLegacySubjectsByLearningArea();

    @Query("SELECT COUNT(s) FROM DictionarySubjectEntity s WHERE s.isDeleted = false AND s.learningArea IS NOT NULL")
    long countAllDictionarySubjects();

    @Query("SELECT COUNT(s) FROM SubjectEntity s WHERE s.learningArea IS NOT NULL")
    long countAllLegacySubjects();

    @Query("SELECT la.id FROM DictionaryLearningAreaEntity la WHERE la.isDeleted = false AND la.id NOT IN " +
           "(SELECT DISTINCT s.learningArea.id FROM DictionarySubjectEntity s WHERE s.isDeleted = false AND s.learningArea IS NOT NULL) " +
           "AND la.id NOT IN (SELECT DISTINCT s.learningArea.id FROM SubjectEntity s WHERE s.learningArea IS NOT NULL)")
    List<Long> findUnusedLearningAreaIds();
}
