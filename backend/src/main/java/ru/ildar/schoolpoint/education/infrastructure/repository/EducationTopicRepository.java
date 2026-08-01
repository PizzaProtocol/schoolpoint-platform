package ru.ildar.schoolpoint.education.infrastructure.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.education.domain.model.Topic;

import java.util.List;
import java.util.Optional;

@Repository
public interface EducationTopicRepository extends JpaRepository<Topic, Long> {

    @EntityGraph(attributePaths = {"curriculum"})
    Optional<Topic> findByIdAndIsDeletedFalse(Long id);

    @EntityGraph(attributePaths = {"curriculum"})
    Optional<Topic> findByIdAndCurriculumIdAndIsDeletedFalse(Long id, Long curriculumId);

    @EntityGraph(attributePaths = {"curriculum"})
    Page<Topic> findByCurriculumIdAndIsDeletedFalse(Long curriculumId, Pageable pageable);

    @EntityGraph(attributePaths = {"curriculum"})
    List<Topic> findByCurriculumIdAndIsDeletedFalseOrderBySortOrderAsc(Long curriculumId);

    @EntityGraph(attributePaths = {"curriculum"})
    @Query("SELECT t FROM Topic t WHERE t.isDeleted = false AND t.curriculum.id = :curriculumId AND " +
           "(:search IS NULL OR LOWER(t.title) LIKE LOWER(CONCAT('%', :search, '%')) " +
           "OR LOWER(t.code) LIKE LOWER(CONCAT('%', :search, '%')))")
    Page<Topic> search(@Param("curriculumId") Long curriculumId,
                       @Param("search") String search, Pageable pageable);

    Optional<Topic> findByCurriculumIdAndCodeAndIsDeletedFalse(Long curriculumId, String code);

    boolean existsByCurriculumIdAndCodeAndIsDeletedFalse(Long curriculumId, String code);

    boolean existsByCurriculumIdAndCodeAndIdNotAndIsDeletedFalse(Long curriculumId, String code, Long excludeId);

    boolean existsByCurriculumIdAndSortOrderAndIsDeletedFalse(Long curriculumId, Integer sortOrder);

    boolean existsByCurriculumIdAndSortOrderAndIdNotAndIsDeletedFalse(Long curriculumId, Integer sortOrder, Long excludeId);

    long countByCurriculumIdAndIsDeletedFalse(Long curriculumId);

    boolean existsByCurriculumIdAndIsDeletedFalse(Long curriculumId);
}
