package ru.ildar.schoolpoint.education.infrastructure.repository;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.education.domain.model.HomeworkItem;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface EducationHomeworkItemRepository extends JpaRepository<HomeworkItem, Long> {

    Optional<HomeworkItem> findByIdAndIsDeletedFalse(Long id);

    Optional<HomeworkItem> findByIdAndHomeworkIdAndIsDeletedFalse(Long id, Long homeworkId);

    @EntityGraph(attributePaths = {"exercise", "exercise.lesson", "test"})
    List<HomeworkItem> findByHomeworkIdAndIsDeletedFalseOrderBySortOrderAsc(Long homeworkId);

    boolean existsByHomeworkIdAndExerciseIdAndIsDeletedFalse(Long homeworkId, Long exerciseId);

    boolean existsByHomeworkIdAndTestIdAndIsDeletedFalse(Long homeworkId, UUID testId);

    long countByHomeworkIdAndIsDeletedFalse(Long homeworkId);

    @Query("SELECT COALESCE(MAX(hi.sortOrder), 0) FROM HomeworkItem hi WHERE hi.homework.id = :homeworkId AND hi.isDeleted = false")
    int maxSortOrderByHomeworkId(@Param("homeworkId") Long homeworkId);
}
