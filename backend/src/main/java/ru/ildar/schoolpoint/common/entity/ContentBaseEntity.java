package ru.ildar.schoolpoint.common.entity;

import jakarta.persistence.Column;
import jakarta.persistence.EntityListeners;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.MappedSuperclass;
import jakarta.persistence.Version;
import java.time.Instant;
import lombok.Getter;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.LastModifiedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;

/**
 * Base entity for new content aggregates (CMF, Education, Assessment contexts).
 * 
 * <p>Provides:
 * <ul>
 *   <li>BIGINT primary key</li>
 *   <li>Audit fields (createdAt, updatedAt, createdBy, updatedBy)</li>
 *   <li>Optimistic locking (version)</li>
 *   <li>Soft delete (deletedAt, isDeleted)</li>
 * </ul>
 * 
 * <p>This entity follows the approved Database Model specification.
 */
@Getter
@MappedSuperclass
@EntityListeners(AuditingEntityListener.class)
public abstract class ContentBaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    protected Long id;

    @CreatedDate
    @Column(name = "created_at", nullable = false, updatable = false)
    protected Instant createdAt;

    @LastModifiedDate
    @Column(name = "updated_at", nullable = false)
    protected Instant updatedAt;

    @Column(name = "created_by", nullable = false)
    protected Long createdBy;

    @Column(name = "updated_by", nullable = false)
    protected Long updatedBy;

    @Version
    @Column(nullable = false)
    protected Long version = 0L;

    @Column(name = "deleted_at")
    protected Instant deletedAt;

    @Column(name = "is_deleted", nullable = false)
    protected Boolean isDeleted = false;

    protected ContentBaseEntity() {
    }

    public void markDeleted(Long userId) {
        this.deletedAt = Instant.now();
        this.isDeleted = true;
        this.updatedBy = userId;
        this.updatedAt = Instant.now();
    }

    public void restore(Long userId) {
        this.deletedAt = null;
        this.isDeleted = false;
        this.updatedBy = userId;
        this.updatedAt = Instant.now();
    }

    public boolean isDeleted() {
        return Boolean.TRUE.equals(isDeleted);
    }
}
