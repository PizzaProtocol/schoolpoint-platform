package ru.ildar.schoolpoint.dictionary.educationsystem.statistics;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.persistence.Tuple;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.common.entity.ContentBaseEntity;

import java.util.Collections;
import java.util.List;
import java.util.Optional;
import java.util.Set;

@Repository
public class EducationSystemStatisticsRepository {

    private static final String STATS_QUERY = """
        SELECT e.id AS id,
               (SELECT COUNT(la) FROM DictionaryLearningAreaEntity la WHERE la.educationSystem.id = e.id AND la.isDeleted = false) AS learningAreas,
               (SELECT COUNT(st) FROM DictionarySubjectTypeEntity st WHERE st.educationSystem.id = e.id AND st.isDeleted = false) AS subjects,
               (SELECT COUNT(p) FROM Program p WHERE p.educationSystem.id = e.id AND p.isDeleted = false) AS programs,
               (SELECT COUNT(s) FROM SchoolEntity s WHERE s.educationSystem.id = e.id AND s.isDeleted = false) AS schoolsCount,
               (SELECT COUNT(sc) FROM SchoolClassEntity sc WHERE sc.localEducationSystem.id = e.id) AS classesWithOverride
        FROM EducationSystemEntity e
        WHERE e.isDeleted = false
    """;

    @PersistenceContext
    private EntityManager em;

    public List<EducationSystemStatsProjection> findAllStats() {
        List<Tuple> rows = em.createQuery(STATS_QUERY, Tuple.class).getResultList();
        return mapToProjections(rows);
    }

    public Optional<EducationSystemStatsProjection> findStatsBySystemId(Long systemId) {
        String sql = STATS_QUERY + " AND e.id = :id";
        List<Tuple> rows = em.createQuery(sql, Tuple.class)
                .setParameter("id", systemId)
                .getResultList();
        return rows.isEmpty() ? Optional.empty() : Optional.of(mapToProjection(rows.get(0)));
    }

    public List<EducationSystemStatsProjection> findStatsBySystemIds(Set<Long> systemIds) {
        if (systemIds == null || systemIds.isEmpty()) return Collections.emptyList();
        String sql = STATS_QUERY + " AND e.id IN :ids";
        List<Tuple> rows = em.createQuery(sql, Tuple.class)
                .setParameter("ids", systemIds)
                .getResultList();
        return mapToProjections(rows);
    }

    private List<EducationSystemStatsProjection> mapToProjections(List<Tuple> rows) {
        return rows.stream().map(this::mapToProjection).toList();
    }

    private EducationSystemStatsProjection mapToProjection(Tuple row) {
        return new EducationSystemStatsProjection() {
            @Override public Long getId() { return row.get("id", Long.class); }
            @Override public int getLearningAreas() { return row.get("learningAreas", Number.class).intValue(); }
            @Override public int getSubjects() { return row.get("subjects", Number.class).intValue(); }
            @Override public int getPrograms() { return row.get("programs", Number.class).intValue(); }
            @Override public int getSchoolsCount() { return row.get("schoolsCount", Number.class).intValue(); }
            @Override public int getClassesWithOverride() { return row.get("classesWithOverride", Number.class).intValue(); }
        };
    }
}
