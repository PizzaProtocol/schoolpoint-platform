package ru.ildar.schoolpoint.education.domain.model;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.common.entity.ContentBaseEntity;

import java.util.UUID;

@Entity
@Table(name = "program")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Program extends ContentBaseEntity {

    @Column(name = "title", nullable = false, length = 255)
    private String title;

    @Column(name = "description", columnDefinition = "TEXT")
    private String description;

    @Column(name = "goals", columnDefinition = "TEXT")
    private String goals;

    @Column(name = "current_version", nullable = false)
    private Integer currentVersion = 0;

    @Column(name = "published_version")
    private Integer publishedVersion;

    @Column(name = "snapshot_id")
    private UUID snapshotId;

    public Program(String title, String description, String goals, Long createdBy) {
        this.title = title;
        this.description = description;
        this.goals = goals;
        this.currentVersion = 0;
        this.createdBy = createdBy;
        this.updatedBy = createdBy;
    }

    public void update(String title, String description, String goals, Long updatedBy) {
        this.title = title;
        this.description = description;
        this.goals = goals;
        this.updatedBy = updatedBy;
    }

    public void incrementVersion() {
        this.currentVersion++;
    }

    public void publish(Integer version, UUID snapshotId, Long publishedBy) {
        this.publishedVersion = version;
        this.snapshotId = snapshotId;
        this.updatedBy = publishedBy;
    }

    public void unpublish(Long userId) {
        this.publishedVersion = null;
        this.snapshotId = null;
        this.updatedBy = userId;
    }
}
