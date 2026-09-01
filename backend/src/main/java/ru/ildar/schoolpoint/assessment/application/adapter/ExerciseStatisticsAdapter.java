package ru.ildar.schoolpoint.assessment.application.adapter;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.assessment.domain.AssessmentQuestionRepository;
import ru.ildar.schoolpoint.education.application.dto.ExerciseStatsProjection;
import ru.ildar.schoolpoint.education.application.port.out.ExerciseStatisticsPort;

import java.util.Collection;
import java.util.Collections;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

/**
 * Adapter implementing {@link ExerciseStatisticsPort} using the Assessment
 * module's repository. Encapsulates the aggregation query behind the port boundary.
 */
@Component
@RequiredArgsConstructor
public class ExerciseStatisticsAdapter implements ExerciseStatisticsPort {

    private final AssessmentQuestionRepository questionRepository;

    @Override
    public Map<Long, ExerciseStatsProjection> getStatsForExerciseIds(Collection<Long> exerciseIds) {
        if (exerciseIds == null || exerciseIds.isEmpty()) {
            return Collections.emptyMap();
        }
        return questionRepository.findStatsByExerciseIds(exerciseIds)
                .stream()
                .collect(Collectors.toMap(
                        ExerciseStatsProjection::exerciseId,
                        stats -> stats));
    }

    @Override
    public Optional<ExerciseStatsProjection> getStatsForExerciseId(Long exerciseId) {
        if (exerciseId == null) {
            return Optional.empty();
        }
        return questionRepository.findStatsByExerciseId(exerciseId);
    }
}
