package ru.ildar.schoolpoint.tenant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.common.entity.ContentBaseEntity;
import ru.ildar.schoolpoint.dictionary.educationsystem.entity.EducationSystemEntity;

import java.time.Instant;
import java.util.Objects;

@Entity(name = "TenantEducationSystemEntity")
@Table(name = "tenant_education_system", uniqueConstraints = {
    @UniqueConstraint(name = "uk_tenant_edu_system", columnNames = {"tenant_id", "education_system_id"})
})
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class TenantEducationSystemEntity extends ContentBaseEntity {

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "tenant_id", nullable = false)
    private TenantEntity tenant;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "education_system_id", nullable = false)
    private EducationSystemEntity educationSystem;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private TenantEducationSystemStatus status = TenantEducationSystemStatus.ACTIVE;

    /** Timestamp of the most recent activation of this link. */
    @Column(name = "activated_at")
    private Instant activatedAt;

    /** User ID who last activated this link. */
    @Column(name = "activated_by")
    private Long activatedBy;

    public TenantEducationSystemEntity(TenantEntity tenant, EducationSystemEntity educationSystem,
                                       Long createdBy) {
        this.tenant = Objects.requireNonNull(tenant, "tenant must not be null");
        this.educationSystem = Objects.requireNonNull(educationSystem, "educationSystem must not be null");
        this.status = TenantEducationSystemStatus.ACTIVE;
        this.activatedAt = Instant.now();
        this.activatedBy = Objects.requireNonNull(createdBy, "createdBy must not be null");
        this.createdBy = createdBy;
        this.updatedBy = createdBy;
    }

    public void suspend(Long userId) {
        Objects.requireNonNull(userId, "userId must not be null");
        if (this.status != TenantEducationSystemStatus.SUSPENDED) {
            this.status = TenantEducationSystemStatus.SUSPENDED;
            this.updatedBy = userId;
        }
    }

    public void activate(Long userId) {
        Objects.requireNonNull(userId, "userId must not be null");
        if (this.status != TenantEducationSystemStatus.ACTIVE) {
            this.status = TenantEducationSystemStatus.ACTIVE;
            this.activatedAt = Instant.now();
            this.activatedBy = userId;
            this.updatedBy = userId;
        }
    }
}
