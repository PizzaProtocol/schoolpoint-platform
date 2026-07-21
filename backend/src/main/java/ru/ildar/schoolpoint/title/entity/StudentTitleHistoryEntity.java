package ru.ildar.schoolpoint.title.entity;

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
import ru.ildar.schoolpoint.common.entity.BaseEntity;
import ru.ildar.schoolpoint.profile.entity.StudentProfileEntity;

import java.time.Instant;

@Entity
@Getter
@Setter
@NoArgsConstructor
@Table(
    name = "student_title_history",
    indexes = {
        @Index(name = "idx_student_title_history_student", columnList = "student_profile_id"),
        @Index(name = "idx_student_title_history_title", columnList = "student_title_id"),
        @Index(name = "idx_student_title_history_earned_at", columnList = "earned_at")
    },
    uniqueConstraints = {
        @UniqueConstraint(name = "uk_student_title_history_student_title", columnNames = {"student_profile_id", "student_title_id"})
    }
)
public class StudentTitleHistoryEntity extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "student_profile_id", nullable = false, referencedColumnName = "user_id")
    private StudentProfileEntity studentProfile;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "student_title_id", nullable = false)
    private TitleEntity title;

    @Column(name = "earned_at", nullable = false)
    private Instant earnedAt;
}
