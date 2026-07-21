package ru.ildar.schoolpoint.dictionary.gradescale.entity;

/**
 * Test factory for creating GradeScaleEntity instances with specific IDs.
 * Uses the package-private setter to avoid reflection.
 */
public final class GradeScaleTestFactory {

    private GradeScaleTestFactory() {
        // Utility class
    }

    public static GradeScaleEntity createScale(Long id, String code, String name, int minValue, int maxValue, boolean active) {
        GradeScaleEntity scale = new GradeScaleEntity(code, name, minValue, maxValue);
        scale.setId(id);
        scale.setActive(active);
        return scale;
    }

    public static GradeScaleEntity createActiveScale(Long id, int minValue, int maxValue) {
        return createScale(id, "TEST_SCALE", "Test Scale", minValue, maxValue, true);
    }

    public static GradeScaleEntity createInactiveScale(Long id, int minValue, int maxValue) {
        return createScale(id, "INACTIVE_SCALE", "Inactive Scale", minValue, maxValue, false);
    }
}