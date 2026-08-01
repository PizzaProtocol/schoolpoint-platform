package ru.ildar.schoolpoint.dictionary.educationsystem.statistics;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.dictionary.educationsystem.dto.EducationSystemStats;
import ru.ildar.schoolpoint.dictionary.educationsystem.model.EducationSystemReadiness;

import java.util.HashMap;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;

@Service
@RequiredArgsConstructor
public class EducationSystemStatisticsService {

    private final EducationSystemStatisticsRepository statsRepository;
    private final EducationSystemReadinessCalculator readinessCalculator;

    @Transactional(readOnly = true)
    public Map<Long, EducationSystemStats> getAllStatsMap() {
        java.util.List<EducationSystemStatsProjection> projections = statsRepository.findAllStats();
        Map<Long, EducationSystemStats> result = new HashMap<>(projections.size());
        for (EducationSystemStatsProjection p : projections) {
            result.put(p.getId(), toStats(p));
        }
        return result;
    }

    @Transactional(readOnly = true)
    public Optional<EducationSystemStats> getStatsForSystem(Long systemId) {
        Objects.requireNonNull(systemId, "systemId must not be null");
        return statsRepository.findStatsBySystemId(systemId)
                .map(this::toStats);
    }

    public EducationSystemReadiness computeReadiness(EducationSystemStats stats) {
        return readinessCalculator.compute(stats);
    }

    private EducationSystemStats toStats(EducationSystemStatsProjection p) {
        return new EducationSystemStats(
                p.getLearningAreas(),
                p.getSubjects(),
                p.getPrograms(),
                p.getSchoolsCount(),
                p.getClassesWithOverride()
        );
    }
}
