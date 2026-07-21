package ru.ildar.schoolpoint.programs.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.common.entity.BaseEntity;

@Getter
@NoArgsConstructor
@Entity
@Table(
    name = "programs",
    uniqueConstraints = {
        @UniqueConstraint(
            name = "uk_programs_name",
            columnNames = {"name"}
        )
    },
    indexes = {
        @Index(name = "idx_programs_active", columnList = "is_active"),
        @Index(name = "idx_programs_sort", columnList = "sort_order")
    }
)
public class ProgramEntity extends BaseEntity {

    @Column(nullable = false, length = 255)
    private String name;

    @Column(length = 50)
    private String code;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(name = "sort_order", nullable = false)
    private int sortOrder;

    @Column(name = "is_active", nullable = false)
    private boolean active = true;

    @Column(name = "created_by")
    private String createdBy;

    @Column(name = "updated_by")
    private String updatedBy;

    public ProgramEntity(String name, int sortOrder) {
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

    private void setName(String name) {
        if (name == null || name.isBlank()) {
            throw new IllegalArgumentException("Program name must not be null or blank");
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
