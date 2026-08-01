package ru.ildar.schoolpoint.dictionary.educationsystem.statistics;

public interface EducationSystemStatsProjection {
    Long getId();
    int getLearningAreas();
    int getSubjects();
    int getPrograms();
    int getSchoolsCount();
    int getClassesWithOverride();
}
