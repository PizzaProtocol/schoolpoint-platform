package ru.ildar.schoolpoint.subject_dictionary.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.NamedAttributeNode;
import jakarta.persistence.NamedEntityGraph;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.audit.annotation.AuditableEntity;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.common.entity.BaseEntity;
import ru.ildar.schoolpoint.dictionary.learningarea.entity.LearningAreaEntity;
import ru.ildar.schoolpoint.dictionary.subjecttype.entity.SubjectTypeEntity;

@Getter
@NoArgsConstructor
@Entity
@NamedEntityGraph(
    name = "SubjectEntity.withDetails",
    attributeNodes = {
        @NamedAttributeNode("type"),
        @NamedAttributeNode("learningArea")
    }
)
@Table(
    name = "subject_dictionary",
    uniqueConstraints = {
        @UniqueConstraint(
            name = "uk_subject_dictionary_name_type",
            columnNames = {"name", "subject_type_id"}
        )
    },
    indexes = {
        @Index(name = "idx_subject_dictionary_name", columnList = "name"),
        @Index(name = "idx_subject_dictionary_type", columnList = "subject_type_id"),
        @Index(name = "idx_subject_active", columnList = "is_active"),
        @Index(name = "idx_subject_type_active", columnList = "subject_type_id, is_active")
    }
)
public class SubjectEntity extends BaseEntity implements AuditableEntity {

    public static final int DEFAULT_SORT_ORDER = 1;

    @Column(nullable = false, length = 100)
    private String name;

    @Column(name = "name_key", nullable = false, length = 255)
    private String nameKey;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "subject_type_id", nullable = false)
    private SubjectTypeEntity type;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "learning_area_id")
    private LearningAreaEntity learningArea;

    @Column(name = "sort_order", nullable = false)
    private int sortOrder;

    @Column(name = "is_active", nullable = false)
    private boolean active = true;

    // ── Factory ──────────────────────────────────────────────────────────

    public static SubjectEntity create(String name, SubjectTypeEntity type, int sortOrder) {
        SubjectEntity entity = new SubjectEntity();
        entity.name = validateName(name);
        entity.nameKey = buildNameKey(entity.name);
        entity.type = validateType(type);
        entity.sortOrder = validateSortOrder(sortOrder);
        return entity;
    }

    public static SubjectEntity create(String name, SubjectTypeEntity type) {
        return create(name, type, DEFAULT_SORT_ORDER);
    }

    // ── State mutators ───────────────────────────────────────────────────
    // Each method:
    //   • validates input where applicable
    //   • compares current state with requested state
    //   • returns true only when state actually changed

    public boolean rename(String newName) {
        String normalized = validateName(newName);
        if (this.name.equals(normalized)) {
            return false;
        }
        this.name = normalized;
        this.nameKey = buildNameKey(normalized);
        return true;
    }

    public boolean changeType(SubjectTypeEntity newType) {
        if (newType == null) {
            throw new IllegalArgumentException("Subject type must not be null");
        }
        if (this.type != null && this.type.getId() != null
                && this.type.getId().equals(newType.getId())) {
            return false;
        }
        this.type = newType;
        return true;
    }

    public boolean changeLearningArea(LearningAreaEntity newLearningArea) {
        if (this.learningArea == null && newLearningArea == null) {
            return false;
        }
        if (this.learningArea != null && newLearningArea != null
                && this.learningArea.getId() != null && newLearningArea.getId() != null
                && this.learningArea.getId().equals(newLearningArea.getId())) {
            return false;
        }
        this.learningArea = newLearningArea;
        return true;
    }

    public boolean reorder(int newSortOrder) {
        int validated = validateSortOrder(newSortOrder);
        if (this.sortOrder == validated) {
            return false;
        }
        this.sortOrder = validated;
        return true;
    }

    public boolean setActive(boolean active) {
        if (this.active == active) {
            return false;
        }
        this.active = active;
        return true;
    }

    // ── Name key builder ─────────────────────────────────────────────────
    // Single place where nameKey derivation logic lives.
    // Currently returns the raw name; can be extended with slug/transliteration.

    private static String buildNameKey(String validatedName) {
        return validatedName;
    }

    // ── Internal validators ──────────────────────────────────────────────

    private static String validateName(String name) {
        if (name == null || name.isBlank()) {
            throw new IllegalArgumentException("Subject name must not be null or blank");
        }
        return name.trim();
    }

    private static SubjectTypeEntity validateType(SubjectTypeEntity type) {
        if (type == null) {
            throw new IllegalArgumentException("Subject type must not be null");
        }
        return type;
    }

    private static int validateSortOrder(int sortOrder) {
        if (sortOrder <= 0) {
            throw new IllegalArgumentException("Sort order must be positive");
        }
        return sortOrder;
    }

    // ── AuditableEntity ──────────────────────────────────────────────────

    @Override
    public AuditEventType auditCreateEvent() { return AuditEventType.SUBJECT_CREATED; }

    @Override
    public AuditEventType auditUpdateEvent() { return AuditEventType.SUBJECT_UPDATED; }

    @Override
    public AuditEventType auditDeleteEvent() { return AuditEventType.SUBJECT_DELETED; }

    @Override
    public AuditEventType auditArchivedEvent() { return AuditEventType.SUBJECT_ARCHIVED; }

    @Override
    public AuditEventType auditRestoredEvent() { return AuditEventType.SUBJECT_RESTORED; }

    @Override
    public String auditResourceType() { return "SUBJECT"; }

    @Override
    public String auditResourceId() { return getId() != null ? getId().toString() : null; }

    @Override
    public String auditResourceName() { return name; }
}
