package ru.ildar.schoolpoint.education.domain.model;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.common.entity.ContentBaseEntity;

import java.util.UUID;

@Entity
@Table(name = "activity", uniqueConstraints = {
    @UniqueConstraint(name = "uk_activity_lesson_code", columnNames = {"lesson_id", "code"})
})
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Activity extends ContentBaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "lesson_id", nullable = false)
    private Lesson lesson;

    @Column(name = "code", nullable = false, length = 50)
    private String code;

    @Column(name = "title", nullable = false, length = 255)
    private String title;

    @Column(name = "description", columnDefinition = "TEXT")
    private String description;

    @Column(name = "activity_type", nullable = false, length = 30)
    private String activityType;

    @Column(name = "quiz_id")
    private UUID quizId;

    @Column(name = "media_id")
    private Long mediaId;

    @Column(name = "sort_order", nullable = false)
    private Integer sortOrder;

    public Activity(Lesson lesson, String code, String title, String description, String activityType, Integer sortOrder, Long createdBy) {
        this.lesson = lesson;
        this.code = code;
        this.title = title;
        this.description = description;
        this.activityType = activityType;
        this.sortOrder = sortOrder;
        this.createdBy = createdBy;
        this.updatedBy = createdBy;
    }

    public void update(String title, String description, String activityType, Integer sortOrder, Long updatedBy) {
        this.title = title;
        this.description = description;
        this.activityType = activityType;
        this.sortOrder = sortOrder;
        this.updatedBy = updatedBy;
    }

    public void setQuizId(UUID quizId) {
        this.quizId = quizId;
    }

    public void setMediaId(Long mediaId) {
        this.mediaId = mediaId;
    }
}
