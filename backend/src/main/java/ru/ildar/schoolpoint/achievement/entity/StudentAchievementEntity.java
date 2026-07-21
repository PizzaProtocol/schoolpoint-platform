package ru.ildar.schoolpoint.achievement.entity;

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
import lombok.Setter;
import ru.ildar.schoolpoint.audit.annotation.AuditableEntity;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.common.entity.BaseEntity;
import ru.ildar.schoolpoint.profile.entity.StudentProfileEntity;

import java.time.Instant;

@Entity
@Getter
@Setter
@NoArgsConstructor
@Table(
    name = "student_achievements",
    indexes = {
        @Index(name = "idx_student_achievements_student", columnList = "student_profile_id"),
        @Index(name = "idx_student_achievements_achievement", columnList = "achievement_id"),
        @Index(name = "idx_student_achievements_earned_at", columnList = "earned_at")
    },
    uniqueConstraints = {
        @UniqueConstraint(name = "uk_student_achievement", columnNames = {"student_profile_id", "achievement_id"})
    }
)
public class StudentAchievementEntity extends BaseEntity implements AuditableEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "student_profile_id", nullable = false, referencedColumnName = "user_id")
    private StudentProfileEntity studentProfile;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "achievement_id", nullable = false)
    private AchievementEntity achievement;

    @Column(name = "earned_at", nullable = false)
    private Instant earnedAt;

    @Override
    public AuditEventType auditCreateEvent() { return AuditEventType.ACHIEVEMENT_CREATED; }

    @Override
    public AuditEventType auditUpdateEvent() { return AuditEventType.ACHIEVEMENT_UPDATED; }

    @Override
    public AuditEventType auditDeleteEvent() { return AuditEventType.ACHIEVEMENT_DELETED; }

    @Override
    public String auditResourceType() { return "STUDENT_ACHIEVEMENT"; }

    @Override
    public String auditResourceId() { return getId() != null ? getId().toString() : null; }

    @Override
    public String auditResourceName() { return achievement != null ? achievement.getCode() : null; }
}
