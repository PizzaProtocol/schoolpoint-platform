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
import ru.ildar.schoolpoint.education.infrastructure.repository.ExerciseGradeRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ExerciseTopicRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ExerciseTagRepository;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ExerciseQueryService {

    private final ExercisePersistencePort exerciseRepository;
    private final ExerciseMapper exerciseMapper;
    private final ExerciseStatisticsPort exerciseStatisticsPort;
    private final SchoolContext schoolContext;
    private final ExerciseGradeRepository exerciseGradeRepository;
    private final ExerciseTopicRepository exerciseTopicRepository;
    private final ExerciseTagRepository exerciseTagRepository;

    public Page<ExerciseResponse> findAll(Pageable pageable) {
        Long schoolId = resolveSchoolId();
        Long currentUserId = resolveCurrentUserId();
        Page<Exercise> page = exerciseRepository.findVisibleBySchoolIdOrderByCreatedAtDesc(schoolId, currentUserId, pageable);
        return enrichWithStatsAndAssociations(page, currentUserId);
    }

    public Page<ExerciseResponse> search(String search, Pageable pageable) {
        Long schoolId = resolveSchoolId();
        Long currentUserId = resolveCurrentUserId();
        String searchPattern = SearchPatternUtil.normalizeSearchPattern(search);
        Page<Exercise> page = exerciseRepository.searchVisibleBySchoolIdAndTitleOrCode(schoolId, currentUserId, searchPattern, pageable);
        return enrichWithStatsAndAssociations(page, currentUserId);
    }

    public Page<ExerciseResponse> findByFilters(String search, ExerciseType type,
                                                 ExerciseStatus status,
                                                 Long topicId, Long subjectId, Long gradeId,
                                                 Pageable pageable) {
        Long schoolId = resolveSchoolId();
        Long currentUserId = resolveCurrentUserId();
        String searchPattern = SearchPatternUtil.normalizeSearchPattern(search);
        Page<Exercise> page = exerciseRepository.findVisibleBySchoolIdAndFiltersWithSearch(
                schoolId, currentUserId, searchPattern, type, status, topicId, subjectId, gradeId, pageable);
        return enrichWithStatsAndAssociations(page, currentUserId);
    }

    public ExerciseResponse findById(Long id) {
        Long schoolId = resolveSchoolId();
        Long currentUserId = resolveCurrentUserId();
        Exercise exercise = exerciseRepository.findByIdAndSchoolIdVisible(id, schoolId, currentUserId)
                .orElseThrow(() -> new IllegalArgumentException("Exercise not found with id: " + id));
        ExerciseStatsProjection stats = exerciseStatisticsPort.getStatsForExerciseId(id)
                .orElse(ExerciseStatsProjection.empty(id));
        List<Long> gradeIds = exerciseGradeRepository.findGradeIdsByExerciseId(id);
        List<Long> topicIds = exerciseTopicRepository.findTopicIdsByExerciseId(id);
        List<UUID> tagIds = exerciseTagRepository.findTagIdsByExerciseId(id);
        return exerciseMapper.toResponse(exercise, stats, gradeIds, topicIds, tagIds);
    }

    public ExerciseResponse toResponse(Exercise exercise) {
        return exerciseMapper.toResponse(exercise);
    }

    private Long resolveSchoolId() {
        return schoolContext.getCurrent()
                .map(SchoolContextData::id)
                .orElse(null);
    }

    private Long resolveCurrentUserId() {
        try {
            org.springframework.security.core.Authentication auth =
                    org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
            if (auth != null && auth.getPrincipal() instanceof ru.ildar.schoolpoint.auth.model.CurrentUser user) {
                return user.userId();
            }
        } catch (Exception ignored) {
        }
        return null;
    }

    private Map<Long, List<Long>> toGroupedLongMap(List<Object[]> rows) {
        Map<Long, List<Long>> result = new HashMap<>();
        for (Object[] row : rows) {
            Long exerciseId = (Long) row[0];
            Long value = (Long) row[1];
            result.computeIfAbsent(exerciseId, k -> new ArrayList<>()).add(value);
        }
        return result;
    }

    private Map<Long, List<UUID>> toGroupedUuidMap(List<Object[]> rows) {
        Map<Long, List<UUID>> result = new HashMap<>();
        for (Object[] row : rows) {
            Long exerciseId = (Long) row[0];
            UUID value = (UUID) row[1];
            result.computeIfAbsent(exerciseId, k -> new ArrayList<>()).add(value);
        }
        return result;
    }

    private Page<ExerciseResponse> enrichWithStatsAndAssociations(Page<Exercise> page, Long currentUserId) {
        List<Long> exerciseIds = page.getContent().stream()
                .map(Exercise::getId)
                .toList();
        if (exerciseIds.isEmpty()) {
            return page.map(e -> exerciseMapper.toResponse(e, null, null, null, null));
        }
        Map<Long, ExerciseStatsProjection> statsMap = exerciseStatisticsPort.getStatsForExerciseIds(exerciseIds);
        Map<Long, List<Long>> gradeIdsMap = toGroupedLongMap(exerciseGradeRepository.findGradeIdsByExerciseIds(exerciseIds));
        Map<Long, List<Long>> topicIdsMap = toGroupedLongMap(exerciseTopicRepository.findTopicIdsByExerciseIds(exerciseIds));
        Map<Long, List<UUID>> tagIdsMap = toGroupedUuidMap(exerciseTagRepository.findTagIdsByExerciseIds(exerciseIds));
        return page.map(exercise -> {
            ExerciseStatsProjection stats = statsMap.getOrDefault(
                    exercise.getId(),
                    ExerciseStatsProjection.empty(exercise.getId()));
            List<Long> grades = gradeIdsMap.getOrDefault(exercise.getId(), Collections.emptyList());
            List<Long> topics = topicIdsMap.getOrDefault(exercise.getId(), Collections.emptyList());
            List<UUID> tags = tagIdsMap.getOrDefault(exercise.getId(), Collections.emptyList());
            return exerciseMapper.toResponse(exercise, stats, grades, topics, tags);
        });
    }
}
