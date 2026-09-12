package ru.ildar.schoolpoint.education.infrastructure.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.education.domain.model.ExerciseTopic;
import ru.ildar.schoolpoint.education.domain.model.Topic;

import java.util.List;
import java.util.Map;

@Repository
public interface ExerciseTopicRepository extends JpaRepository<ExerciseTopic, Long> {

    List<ExerciseTopic> findByExerciseId(Long exerciseId);

    @Modifying
    @Query("DELETE FROM ExerciseTopic et WHERE et.exerciseId = :exerciseId AND et.topicId IN :topicIds")
    int deleteByExerciseIdAndTopicIds(@Param("exerciseId") Long exerciseId,
                                       @Param("topicIds") List<Long> topicIds);

    @Query("SELECT et.topicId FROM ExerciseTopic et WHERE et.exerciseId = :exerciseId")
    List<Long> findTopicIdsByExerciseId(@Param("exerciseId") Long exerciseId);

    @Query("SELECT et.exerciseId FROM ExerciseTopic et WHERE et.topicId = :topicId")
    List<Long> findExerciseIdsByTopicId(@Param("topicId") Long topicId);

    @Query("SELECT et.exerciseId, et.topicId FROM ExerciseTopic et WHERE et.exerciseId IN :exerciseIds")
    List<Object[]> findTopicIdsByExerciseIds(@Param("exerciseIds") List<Long> exerciseIds);

    @Query("SELECT et.topicId FROM ExerciseTopic et " +
           "JOIN Topic t ON t.id = et.topicId " +
           "JOIN t.programGradeSubject pgs " +
           "JOIN pgs.programGrade pg " +
           "WHERE et.exerciseId = :exerciseId AND t.isDeleted = false " +
           "AND pg.program.id = :programId")
    List<Long> findTopicIdsByExerciseIdAndProgramId(@Param("exerciseId") Long exerciseId,
                                                     @Param("programId") Long programId);
}
