package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.context.SchoolContext;
import ru.ildar.schoolpoint.context.SchoolContextData;
import ru.ildar.schoolpoint.common.util.SearchPatternUtil;
import ru.ildar.schoolpoint.education.application.dto.ExerciseResponse;
import ru.ildar.schoolpoint.education.application.dto.ExerciseStatsProjection;
import ru.ildar.schoolpoint.education.application.mapper.ExerciseMapper;
import ru.ildar.schoolpoint.education.application.port.out.ExerciseStatisticsPort;
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.education.domain.model.ExerciseStatus;
import ru.ildar.schoolpoint.education.domain.model.ExerciseType;
import ru.ildar.schoolpoint.education.application.port.out.ExercisePersistencePort;

import java.util.List;
import java.util.Map;
import java.util.function.Function;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ExerciseQueryService {

    private final ExercisePersistencePort exerciseRepository;
    private final ExerciseMapper exerciseMapper;
    private final ExerciseStatisticsPort exerciseStatisticsPort;
    private final SchoolContext schoolContext;

    public Page<ExerciseResponse> findAll(Pageable pageable) {
        Long schoolId = resolveSchoolId();
        Page<Exercise> page = exerciseRepository.findBySchoolIdOrderByCreatedAtDesc(schoolId, pageable);
        return enrichWithStats(page);
    }

    public Page<ExerciseResponse> search(String search, Pageable pageable) {
        Long schoolId = resolveSchoolId();
        String searchPattern = SearchPatternUtil.normalizeSearchPattern(search);
        Page<Exercise> page = exerciseRepository.searchBySchoolIdAndTitleOrCode(schoolId, searchPattern, pageable);
        return enrichWithStats(page);
    }

    public Page<ExerciseResponse> findByFilters(String search, ExerciseType type,
                                                 ExerciseStatus status,
                                                 Long topicId, Pageable pageable) {
        Long schoolId = resolveSchoolId();
        String searchPattern = SearchPatternUtil.normalizeSearchPattern(search);
        Page<Exercise> page = exerciseRepository.findBySchoolIdAndFiltersWithSearch(
                schoolId, searchPattern, type, status, topicId, pageable);
        return enrichWithStats(page);
    }

    public ExerciseResponse findById(Long id) {
        Long schoolId = resolveSchoolId();
        Exercise exercise = exerciseRepository.findByIdAndSchoolId(id, schoolId)
                .orElseThrow(() -> new IllegalArgumentException("Exercise not found with id: " + id));
        ExerciseStatsProjection stats = exerciseStatisticsPort.getStatsForExerciseId(id)
                .orElse(ExerciseStatsProjection.empty(id));
        return exerciseMapper.toResponse(exercise, stats);
    }

    public ExerciseResponse toResponse(Exercise exercise) {
        return exerciseMapper.toResponse(exercise);
    }

    private Long resolveSchoolId() {
        return schoolContext.getCurrent()
                .map(SchoolContextData::id)
                .orElse(null);
    }

    private Page<ExerciseResponse> enrichWithStats(Page<Exercise> page) {
        List<Long> exerciseIds = page.getContent().stream()
                .map(Exercise::getId)
                .toList();
        if (exerciseIds.isEmpty()) {
            return page.map(e -> exerciseMapper.toResponse(e, null));
        }
        Map<Long, ExerciseStatsProjection> statsMap = exerciseStatisticsPort.getStatsForExerciseIds(exerciseIds);
        return page.map(exercise -> {
            ExerciseStatsProjection stats = statsMap.getOrDefault(
                    exercise.getId(),
                    ExerciseStatsProjection.empty(exercise.getId()));
            return exerciseMapper.toResponse(exercise, stats);
        });
    }
}
