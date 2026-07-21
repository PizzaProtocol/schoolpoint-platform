package ru.ildar.schoolpoint.programs.curriculum.entity;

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
import ru.ildar.schoolpoint.programs.entity.ProgramEntity;

@Getter
@NoArgsConstructor
@Entity(name = "ProgramCurriculumEntity")
@Table(
    name = "program_curriculum",
    uniqueConstraints = {
        @UniqueConstraint(
            name = "uk_program_curriculum_program_name",
            columnNames = {"program_id", "name"}
        ),
        @UniqueConstraint(
            name = "uk_program_curriculum_program_code",
            columnNames = {"program_id", "code"}
        )
    },
    indexes = {
        @Index(name = "idx_program_curriculum_program_id", columnList = "program_id"),
        @Index(name = "idx_program_curriculum_program_sort", columnList = "program_id, sort_order"),
        @Index(name = "idx_program_curriculum_active", columnList = "is_active")
    }
)
public class CurriculumEntity extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "program_id", nullable = false)
    private ProgramEntity program;

    @Column(nullable = false, length = 255)
    private String name;

    @Column(length = 50)
    private String code;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(name = "is_active", nullable = false)
    private boolean active = true;

    @Column(name = "sort_order", nullable = false)
    private int sortOrder;

    @Column(name = "created_by")
    private String createdBy;

    @Column(name = "updated_by")
    private String updatedBy;

    public CurriculumEntity(ProgramEntity program, String name, int sortOrder) {
        setProgram(program);
        setName(name);
        setSortOrder(sortOrder);
    }

    public void rename(String newName) {
        setName(newName);
    }

    public void updateCode(String newCode) {
        this.code = newCode;
    }

    public void updateDescription(String newDescription) {
        this.description = newDescription;
    }

    public void reorder(int newSortOrder) {
        setSortOrder(newSortOrder);
    }

    public void activate() {
        this.active = true;
    }

    public void deactivate() {
        this.active = false;
    }

    public void markCreatedBy(String createdBy) {
        this.createdBy = createdBy;
    }

    public void markUpdatedBy(String updatedBy) {
        this.updatedBy = updatedBy;
    }

    private void setProgram(ProgramEntity program) {
        if (program == null) {
            throw new IllegalArgumentException("Program must not be null");
        }
        this.program = program;
    }

    private void setName(String name) {
        if (name == null || name.isBlank()) {
            throw new IllegalArgumentException("Curriculum name must not be null or blank");
        }
        this.name = name.trim();
    }

    private void setSortOrder(int sortOrder) {
        if (sortOrder < 0) {
            throw new IllegalArgumentException("Sort order must not be negative");
        }
        this.sortOrder = sortOrder;
    }
}
