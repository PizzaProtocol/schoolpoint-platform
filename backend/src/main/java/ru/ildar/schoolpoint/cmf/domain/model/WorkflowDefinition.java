package ru.ildar.schoolpoint.cmf.domain.model;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.cmf.domain.enums.ContentType;
import ru.ildar.schoolpoint.common.entity.ContentBaseEntity;

@Entity
@Table(name = "workflow_definition", uniqueConstraints = {
    @UniqueConstraint(name = "uk_workflow_definition_name_content_type", columnNames = {"name", "content_type"})
})
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class WorkflowDefinition extends ContentBaseEntity {

    @Column(name = "name", nullable = false, length = 100)
    private String name;

    @Enumerated(EnumType.STRING)
    @Column(name = "content_type", nullable = false, length = 50)
    private ContentType contentType;

    @Column(name = "configuration", nullable = false, columnDefinition = "jsonb")
    private String configuration;

    @Column(name = "is_active", nullable = false)
    private Boolean isActive = true;

    public WorkflowDefinition(String name, ContentType contentType, String configuration, Long createdBy) {
        super();
        this.name = name;
        this.contentType = contentType;
        this.configuration = configuration;
        this.isActive = true;
        this.createdBy = createdBy;
        this.updatedBy = createdBy;
    }

    public void updateConfiguration(String newConfiguration, Long userId) {
        this.configuration = newConfiguration;
        this.updatedBy = userId;
        this.updatedAt = java.time.Instant.now();
    }

    public void activate(Long userId) {
        this.isActive = true;
        this.updatedBy = userId;
        this.updatedAt = java.time.Instant.now();
    }

    public void deactivate(Long userId) {
        this.isActive = false;
        this.updatedBy = userId;
        this.updatedAt = java.time.Instant.now();
    }
}
