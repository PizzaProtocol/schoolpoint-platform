package ru.ildar.schoolpoint.education.domain.model;

import java.util.Optional;

public interface AcademicContext {
    AcademicOrganization getAcademicOrganization();
    Optional<EducationSystem> getLocalEducationSystem();
}
