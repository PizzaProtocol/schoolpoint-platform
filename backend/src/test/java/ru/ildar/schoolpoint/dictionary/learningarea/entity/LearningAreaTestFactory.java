package ru.ildar.schoolpoint.dictionary.learningarea.entity;

import org.springframework.test.util.ReflectionTestUtils;
import ru.ildar.schoolpoint.dictionary.educationsystem.entity.EducationSystemEntity;

public final class LearningAreaTestFactory {

    private LearningAreaTestFactory() {
    }

    private static EducationSystemEntity defaultSystem() {
        return new EducationSystemEntity("RUSSIA", "Russia", null, 0L);
    }

    public static LearningAreaEntity createArea(Long id, String code, String name,
                                                 String icon, String color,
                                                 Integer sortOrder, boolean active) {
        LearningAreaEntity area = new LearningAreaEntity(
                code, name, "learning.area." + code + ".name",
                null, icon, color, sortOrder, 0L, defaultSystem());
        ReflectionTestUtils.setField(area, "id", id);
        if (!active) {
            area.deactivate(0L);
        }
        return area;
    }

    public static LearningAreaEntity createActiveArea(Long id, String code, String name) {
        return createArea(id, code, name, "science", "#4CAF50", 10, true);
    }

    public static LearningAreaEntity createInactiveArea(Long id, String code, String name) {
        return createArea(id, code, name, "science", "#4CAF50", 10, false);
    }

    public static LearningAreaEntity createStemArea() {
        return createActiveArea(1L, "stem", "STEM");
    }

    public static LearningAreaEntity createHumanitiesArea() {
        return createActiveArea(2L, "humanities", "Humanities");
    }
}
