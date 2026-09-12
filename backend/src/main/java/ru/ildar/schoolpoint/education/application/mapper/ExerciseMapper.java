package ru.ildar.schoolpoint.education.application.mapper;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.education.application.dto.ExerciseResponse;
import ru.ildar.schoolpoint.education.application.dto.ExerciseStatsProjection;
import ru.ildar.schoolpoint.education.domain.model.Exercise;

import java.util.Collections;
import java.util.List;
import java.util.UUID;

@Component
public class ExerciseMapper {

    public ExerciseResponse toResponse(Exercise exercise) {
        return toResponse(exercise, null, null, null, null);
    }

    public ExerciseResponse toResponse(Exercise exercise, ExerciseStatsProjection stats) {
        return toResponse(exercise, stats, null, null, null);
    }

    public ExerciseResponse toResponse(Exercise exercise, ExerciseStatsProjection stats,
                                        List<Long> gradeIds, List<Long> topicIds, List<UUID> tagIds) {
        ExerciseResponse response = new ExerciseResponse();
        response.setId(exercise.getId());
        response.setCode(exercise.getCode());
        response.setTitle(exercise.getTitle());
        response.setDescription(exercise.getDescription());
        response.setExerciseType(exercise.getExerciseType().name());
        response.setBasePoints(exercise.getBasePoints());
        response.setEstimatedTimeMinutes(exercise.getEstimatedTimeMinutes());
        response.setStatus(exercise.getStatus().name());
        response.setTopicId(exercise.getTopicId());
        response.setSchoolId(exercise.getSchoolId());
        response.setSubjectId(exercise.getSubjectId());
        response.setPurpose(exercise.getPurpose());
        response.setLanguage(exercise.getLanguage());
        response.setVisibilityScope(exercise.getVisibilityScope().name());
        response.setUsageCount(exercise.getUsageCount());
        response.setCreatedAt(exercise.getCreatedAt());
        response.setUpdatedAt(exercise.getUpdatedAt());
        response.setVersion(exercise.getVersion());

        if (stats != null) {
            response.setQuestionsCount(stats.questionsCount() != null ? stats.questionsCount().intValue() : 0);
            response.setTotalPoints(stats.totalPoints() != null ? stats.totalPoints().intValue() : 0);
            response.setAverageDifficultyLevel(stats.averageDifficultyLevel());
        } else {
            response.setQuestionsCount(0);
            response.setTotalPoints(0);
            response.setAverageDifficultyLevel(null);
        }

        response.setGradeIds(gradeIds != null ? gradeIds : Collections.emptyList());
        response.setTopicIds(topicIds != null ? topicIds : Collections.emptyList());
        response.setTagIds(tagIds != null ? tagIds : Collections.emptyList());

        return response;
    }
}
