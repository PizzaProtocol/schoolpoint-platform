package ru.ildar.schoolpoint.cmf.domain.model;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.cmf.domain.enums.ContentType;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "content_snapshot", uniqueConstraints = {
    @UniqueConstraint(name = "uk_content_snapshot_content_type_content_id_version", 
                      columnNames = {"content_type", "content_id", "version_number"})
})
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class ContentSnapshot {

    @Id
    @Column(name = "snapshot_id")
    private UUID snapshotId;

    @Enumerated(EnumType.STRING)
    @Column(name = "content_type", nullable = false, length = 50)
    private ContentType contentType;

    @Column(name = "content_id", nullable = false)
    private Long contentId;

    @Column(name = "version_number", nullable = false)
    private Integer versionNumber;

    @Column(name = "data", nullable = false, columnDefinition = "jsonb")
    private String data;

    @Column(name = "published_at", nullable = false)
    private Instant publishedAt;

    @Column(name = "published_by_id", nullable = false)
    private Long publishedById;

    @Column(name = "snapshot_hash", nullable = false, length = 64)
    private String snapshotHash;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    public ContentSnapshot(ContentType contentType, Long contentId, Integer versionNumber, 
                          String data, Long publishedById) {
        this.snapshotId = UUID.randomUUID();
        this.contentType = contentType;
        this.contentId = contentId;
        this.versionNumber = versionNumber;
        this.data = data;
        this.publishedById = publishedById;
        this.publishedAt = Instant.now();
        this.createdAt = Instant.now();
        this.snapshotHash = calculateHash();
    }

    private String calculateHash() {
        String content = contentType + ":" + contentId + ":" + versionNumber + ":" + data;
        return Integer.toHexString(content.hashCode());
    }

    public boolean isImmutable() {
        return true;
    }
}
