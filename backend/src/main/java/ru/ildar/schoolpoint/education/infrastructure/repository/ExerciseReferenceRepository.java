package ru.ildar.schoolpoint.education.infrastructure.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.education.domain.model.ExerciseReference;

import java.util.List;
import java.util.Optional;

@Repository
public interface ExerciseReferenceRepository extends JpaRepository<ExerciseReference, Long> {

    /**
     * Finds the active (non-deleted) ExerciseReference for a given Activity.
     */
    @Query("SELECT er FROM ExerciseReference er WHERE er.activityId = :activityId AND er.isDeleted = false")
    Optional<ExerciseReference> findActiveByActivityId(@Param("activityId") Long activityId);

    /**
     * Finds all active ExerciseReferences for a given Activity (should be 0 or 1 due to UNIQUE constraint).
     */
    @Query("SELECT er FROM ExerciseReference er WHERE er.activityId = :activityId AND er.isDeleted = false")
    List<ExerciseReference> findAllActiveByActivityId(@Param("activityId") Long activityId);

    /**
     * Finds all active ExerciseReferences that reference a given library exercise (provenance lookup).
     */
    @Query("SELECT er FROM ExerciseReference er WHERE er.originalExerciseId = :exerciseId AND er.isDeleted = false")
    List<ExerciseReference> findAllActiveByOriginalExerciseId(@Param("exerciseId") Long exerciseId);

    /**
     * Checks if an active ExerciseReference exists for a given Activity.
     */
    @Query("SELECT COUNT(er) > 0 FROM ExerciseReference er WHERE er.activityId = :activityId AND er.isDeleted = false")
    boolean existsActiveByActivityId(@Param("activityId") Long activityId);
}
