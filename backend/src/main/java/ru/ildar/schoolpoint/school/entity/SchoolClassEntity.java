package ru.ildar.schoolpoint.school.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.common.entity.BaseEntity;
import ru.ildar.schoolpoint.dictionary.classtemplate.entity.ClassTemplateEntity;

@Entity
@Table(
    name = "school_classes",
    uniqueConstraints = {
        @UniqueConstraint(name = "uk_school_classes_template_year", columnNames = {"class_template_id", "academic_year"})
    },
    indexes = {
        @Index(name = "idx_school_classes_class_template", columnList = "class_template_id"),
        @Index(name = "idx_school_classes_academic_year", columnList = "academic_year")
    }
)
@Getter
@NoArgsConstructor
public class SchoolClassEntity extends BaseEntity {

    @Column(name = "academic_year", nullable = false, length = 20)
    private String academicYear;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "class_template_id", nullable = false)
    private ClassTemplateEntity classTemplate;

    public SchoolClassEntity(ClassTemplateEntity classTemplate, String academicYear) {
        this.classTemplate = classTemplate;
        this.academicYear = academicYear;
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
                ? String.valueOf(classTemplate.getGradeLevel().getLevel())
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
