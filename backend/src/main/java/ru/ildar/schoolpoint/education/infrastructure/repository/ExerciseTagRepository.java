package ru.ildar.schoolpoint.education.infrastructure.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.education.domain.model.ExerciseTag;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@Repository
public interface ExerciseTagRepository extends JpaRepository<ExerciseTag, Long> {

    List<ExerciseTag> findByExerciseId(Long exerciseId);

    @Modifying
    @Query("DELETE FROM ExerciseTag et WHERE et.exerciseId = :exerciseId AND et.tagId IN :tagIds")
    int deleteByExerciseIdAndTagIds(@Param("exerciseId") Long exerciseId,
                                     @Param("tagIds") List<UUID> tagIds);

    @Query("SELECT et.tagId FROM ExerciseTag et WHERE et.exerciseId = :exerciseId")
    List<UUID> findTagIdsByExerciseId(@Param("exerciseId") Long exerciseId);

    @Query("SELECT et.exerciseId FROM ExerciseTag et WHERE et.tagId = :tagId")
    List<Long> findExerciseIdsByTagId(@Param("tagId") UUID tagId);

    @Query("SELECT et.exerciseId, et.tagId FROM ExerciseTag et WHERE et.exerciseId IN :exerciseIds")
    List<Object[]> findTagIdsByExerciseIds(@Param("exerciseIds") List<Long> exerciseIds);
}
