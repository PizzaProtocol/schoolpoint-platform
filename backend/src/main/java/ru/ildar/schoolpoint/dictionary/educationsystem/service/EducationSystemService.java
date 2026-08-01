package ru.ildar.schoolpoint.dictionary.educationsystem.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.common.exception.ResourceHasActiveChildrenException;
import ru.ildar.schoolpoint.dictionary.educationsystem.dto.EducationSystemResponse;
import ru.ildar.schoolpoint.dictionary.educationsystem.dto.EducationSystemStats;
import ru.ildar.schoolpoint.dictionary.educationsystem.entity.EducationSystemEntity;
import ru.ildar.schoolpoint.dictionary.educationsystem.model.EducationSystemReadiness;
import ru.ildar.schoolpoint.dictionary.educationsystem.repository.EducationSystemRepository;
import ru.ildar.schoolpoint.dictionary.educationsystem.statistics.EducationSystemStatisticsService;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationProgramRepository;

import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;

@Service
@RequiredArgsConstructor
public class EducationSystemService {

    private static final String RESOURCE_TYPE = "EducationSystem";

    private final EducationSystemRepository repository;
    private final EducationSystemStatisticsService statisticsService;
    private final EducationProgramRepository programRepository;

    @Transactional(readOnly = true)
    public List<EducationSystemResponse> getAll() {
        List<EducationSystemEntity> systems = repository.findByIsActiveTrueAndIsDeletedFalseOrderByNameAsc();
        if (systems.isEmpty()) return List.of();

        Map<Long, EducationSystemStats> statsMap = statisticsService.getAllStatsMap();

        return systems.stream()
                .map(sys -> toResponse(sys, statsMap.getOrDefault(sys.getId(), EducationSystemStats.EMPTY)))
                .toList();
    }

    @Transactional(readOnly = true)
    public EducationSystemResponse getById(Long id) {
        Objects.requireNonNull(id, "id must not be null");
        EducationSystemEntity entity = repository.findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> new NotFoundException("Education system with id '%s' not found".formatted(id)));

        EducationSystemStats stats = statisticsService.getStatsForSystem(id)
                .orElse(EducationSystemStats.EMPTY);
        return toResponse(entity, stats);
    }

    @Transactional(readOnly = true)
    public EducationSystemResponse getByCode(String code) {
        Objects.requireNonNull(code, "code must not be null");
        EducationSystemEntity entity = repository.findByCodeAndIsActiveTrueAndIsDeletedFalse(code.toUpperCase(Locale.ROOT))
                .orElseThrow(() -> new NotFoundException("Education system with code '%s' not found".formatted(code)));

        EducationSystemStats stats = statisticsService.getStatsForSystem(entity.getId())
                .orElse(EducationSystemStats.EMPTY);
        return toResponse(entity, stats);
    }

    @Transactional
    public void delete(Long id, Long userId) {
        EducationSystemEntity entity = repository.findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> new NotFoundException("Education system with id '%s' not found".formatted(id)));

        if (programRepository.existsByEducationSystemIdAndIsDeletedFalse(id)) {
            throw new ResourceHasActiveChildrenException(
                    RESOURCE_TYPE, "Program",
                    "Cannot delete education system: it has active programs. Delete them first.");
        }

        entity.markDeleted(userId);
        repository.save(entity);
    }

    private EducationSystemResponse toResponse(EducationSystemEntity entity, EducationSystemStats stats) {
        EducationSystemReadiness readiness = statisticsService.computeReadiness(stats);
        return new EducationSystemResponse(
                entity.getId(),
                entity.getCode(),
                entity.getName(),
                entity.getDescription(),
                Boolean.TRUE.equals(entity.getIsActive()),
                stats,
                readiness
        );
    }

}
