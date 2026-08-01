package ru.ildar.schoolpoint.dictionary.classtemplate.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.common.entity.BaseEntity;
import ru.ildar.schoolpoint.dictionary.classletter.entity.ClassLetterEntity;
import ru.ildar.schoolpoint.dictionary.gradelevel.entity.GradeLevelEntity;

@Entity
@Table(name = "class_template", uniqueConstraints = {
    @UniqueConstraint(name = "uk_class_template_level_letter", columnNames = {"grade_level_id", "class_letter_id"})
}, indexes = {
    @Index(name = "idx_class_template_grade_level", columnList = "grade_level_id"),
    @Index(name = "idx_class_template_class_letter", columnList = "class_letter_id"),
    @Index(name = "idx_class_template_active", columnList = "is_active")
})
@Getter
@NoArgsConstructor
public class ClassTemplateEntity extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "grade_level_id", nullable = false)
    private GradeLevelEntity gradeLevel;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "class_letter_id", nullable = false)
    private ClassLetterEntity classLetter;

    @Column(name = "is_active", nullable = false)
    private boolean active = true;

    public ClassTemplateEntity(GradeLevelEntity gradeLevel, ClassLetterEntity classLetter) {
        setGradeLevel(gradeLevel);
        setClassLetter(classLetter);
    }

    public void activate() {
        this.active = true;
    }

    public void deactivate() {
        this.active = false;
    }

    public String getDisplayName() {
        if (gradeLevel == null || classLetter == null) return "";
        return gradeLevel.getSortOrder() + classLetter.getName();
    }

    private void setGradeLevel(GradeLevelEntity gradeLevel) {
        if (gradeLevel == null) {
            throw new IllegalArgumentException("Grade level must not be null");
        }
        this.gradeLevel = gradeLevel;
    }

    private void setClassLetter(ClassLetterEntity classLetter) {
        if (classLetter == null) {
            throw new IllegalArgumentException("Class letter must not be null");
        }
        this.classLetter = classLetter;
    }
}
