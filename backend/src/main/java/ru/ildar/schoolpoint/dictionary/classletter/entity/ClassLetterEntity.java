package ru.ildar.schoolpoint.dictionary.classletter.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.audit.annotation.AuditableEntity;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.common.entity.BaseEntity;

@Entity
@Table(name = "class_letter", uniqueConstraints = {
    @UniqueConstraint(name = "uk_class_letter_code", columnNames = "code")
}, indexes = {
    @Index(name = "idx_class_letter_active", columnList = "is_active"),
    @Index(name = "idx_class_letter_sort_order", columnList = "sort_order")
})
@Getter
@NoArgsConstructor
public class ClassLetterEntity extends BaseEntity implements AuditableEntity {

    @Column(nullable = false, length = 10)
    private String code;

    @Column(nullable = false, length = 50)
    private String name;

    @Column(name = "name_key", nullable = false, length = 255)
    private String nameKey;

    @Column(name = "sort_order", nullable = false)
    private int sortOrder;

    @Column(name = "is_active", nullable = false)
    private boolean active = true;

    public ClassLetterEntity(String code, String name, int sortOrder) {
        setCode(code);
        setName(name);
        setSortOrder(sortOrder);
    }

    public void rename(String newName) {
        setName(newName);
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

    private void setCode(String code) {
        if (code == null || code.isBlank()) {
            throw new IllegalArgumentException("Class letter code must not be null or blank");
        }
        this.code = code.trim();
    }

    private void setName(String name) {
        if (name == null || name.isBlank()) {
            throw new IllegalArgumentException("Class letter name must not be null or blank");
        }
        this.name = name.trim();
    }

    private void setSortOrder(int sortOrder) {
        if (sortOrder <= 0) {
            throw new IllegalArgumentException("Sort order must be positive");
        }
        this.sortOrder = sortOrder;
    }

    @Override
    public AuditEventType auditCreateEvent() { return AuditEventType.CLASS_LETTER_CREATED; }

    @Override
    public AuditEventType auditUpdateEvent() { return AuditEventType.CLASS_LETTER_UPDATED; }

    @Override
    public AuditEventType auditDeleteEvent() { return AuditEventType.CLASS_LETTER_UPDATED; }

    @Override
    public String auditResourceType() { return "CLASS_LETTER"; }

    @Override
    public String auditResourceId() { return getId() != null ? getId().toString() : null; }

    @Override
    public String auditResourceName() { return name; }
}
