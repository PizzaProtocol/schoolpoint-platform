package ru.ildar.schoolpoint.school.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.common.entity.BaseEntity;
import ru.ildar.schoolpoint.dictionary.classtemplate.entity.ClassTemplateEntity;
import ru.ildar.schoolpoint.dictionary.educationsystem.entity.EducationSystemEntity;
import ru.ildar.schoolpoint.education.application.mapper.EducationSystemMapper;
import ru.ildar.schoolpoint.education.domain.model.AcademicContext;
import ru.ildar.schoolpoint.education.domain.model.AcademicOrganization;
import ru.ildar.schoolpoint.education.domain.model.EducationSystem;
import ru.ildar.schoolpoint.school.SchoolEntity;

import java.util.Optional;

@Entity
@Table(
    name = "school_classes",
    uniqueConstraints = {
        @UniqueConstraint(name = "uk_school_classes_template_year", columnNames = {"class_template_id", "academic_year"})
    },
    indexes = {
        @Index(name = "idx_school_classes_class_template", columnList = "class_template_id"),
        @Index(name = "idx_school_classes_academic_year", columnList = "academic_year"),
        @Index(name = "idx_school_classes_school", columnList = "school_id"),
        @Index(name = "idx_school_classes_education_system", columnList = "education_system_id")
    }
)
@Getter
@NoArgsConstructor
public class SchoolClassEntity extends BaseEntity implements AcademicContext {

    @Column(name = "academic_year", nullable = false, length = 20)
    private String academicYear;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "class_template_id", nullable = false)
    private ClassTemplateEntity classTemplate;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "school_id", nullable = false)
    private SchoolEntity school;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "education_system_id")
    private EducationSystemEntity localEducationSystem;

    public SchoolClassEntity(ClassTemplateEntity classTemplate, String academicYear, SchoolEntity school) {
        this.classTemplate = classTemplate;
        this.academicYear = academicYear;
        this.school = school;
    }

    @Override
    public AcademicOrganization getAcademicOrganization() {
        return school;
    }

    @Override
    public Optional<EducationSystem> getLocalEducationSystem() {
        return Optional.ofNullable(localEducationSystem)
                .map(EducationSystemMapper::toDomain);
    }

    /**
     * Computes the display name from the class template.
     * Format: "{gradeLevel}{classLetter}" e.g. "7Б", "10A"
     */
    public String getDisplayName() {
        if (classTemplate == null) {
            return "";
        }
        String level = classTemplate.getGradeLevel() != null
                ? String.valueOf(classTemplate.getGradeLevel().getSortOrder())
                : "";
        String letter = classTemplate.getClassLetter() != null
                ? classTemplate.getClassLetter().getName()
                : "";
        return level + letter;
    }

    public void setAcademicYear(String academicYear) {
        this.academicYear = academicYear;
    }

    public void setClassTemplate(ClassTemplateEntity classTemplate) {
        this.classTemplate = classTemplate;
    }

    public void setSchool(SchoolEntity school) {
        this.school = school;
    }

    public void setLocalEducationSystem(EducationSystemEntity localEducationSystem) {
        this.localEducationSystem = localEducationSystem;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) {
            return true;
        }
        if (!(o instanceof SchoolClassEntity that)) {
            return false;
        }
        return getId() != null && getId().equals(that.getId());
    }

    @Override
    public int hashCode() {
        return getClass().hashCode();
    }
}
