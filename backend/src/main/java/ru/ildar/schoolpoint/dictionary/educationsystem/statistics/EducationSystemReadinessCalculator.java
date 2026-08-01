package ru.ildar.schoolpoint.dictionary.educationsystem.statistics;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.dictionary.educationsystem.dto.EducationSystemStats;
import ru.ildar.schoolpoint.dictionary.educationsystem.model.EducationSystemReadiness;

@Component
public class EducationSystemReadinessCalculator {

    /**
     * Определяет готовность образовательной системы к созданию образовательного контента.
     *
     * <p>Критерии:
     * <ul>
     *   <li>CONFIGURED — есть учебные области, предметы и образовательные программы</li>
     *   <li>PARTIALLY_CONFIGURED — есть хотя бы один из трёх компонентов</li>
     *   <li>NOT_CONFIGURED — ничего нет</li>
     * </ul>
     *
     * <p>Алгоритм расширяется добавлением новых критериев без изменения публичного API.
     */
    public EducationSystemReadiness compute(EducationSystemStats stats) {
        if (stats == null) return EducationSystemReadiness.NOT_CONFIGURED;

        boolean hasLearningAreas = stats.learningAreas() > 0;
        boolean hasSubjects = stats.subjects() > 0;
        boolean hasPrograms = stats.programs() > 0;

        if (hasLearningAreas && hasSubjects && hasPrograms) {
            return EducationSystemReadiness.CONFIGURED;
        }
        if (hasLearningAreas || hasSubjects || hasPrograms) {
            return EducationSystemReadiness.PARTIALLY_CONFIGURED;
        }
        return EducationSystemReadiness.NOT_CONFIGURED;
    }
}
