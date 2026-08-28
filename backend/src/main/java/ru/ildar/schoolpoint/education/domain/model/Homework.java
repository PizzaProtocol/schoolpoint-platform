package ru.ildar.schoolpoint.education.domain.model;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.common.entity.ContentBaseEntity;
import ru.ildar.schoolpoint.common.exception.BusinessException;

import java.util.Objects;

@Entity
@Table(name = "homework")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Homework extends ContentBaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "lesson_id", nullable = false)
    private Lesson lesson;

    @Column(name = "title", length = 255)
    private String title;

    @Column(name = "description", columnDefinition = "TEXT")
    private String description;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private HomeworkStatus status = HomeworkStatus.DRAFT;

    public Homework(Lesson lesson, Long createdBy) {
        this.lesson = lesson;
        this.title = null;
        this.description = null;
        this.status = HomeworkStatus.DRAFT;
        this.createdBy = createdBy;
        this.updatedBy = createdBy;
    }

    public void update(String title, String description, Long updatedBy) {
        ensureEditable();
        this.title = title;
        this.description = description;
        this.updatedBy = updatedBy;
    }

    public void archive(Long userId) {
        ensureEditable();
        this.status = HomeworkStatus.ARCHIVED;
        this.updatedBy = Objects.requireNonNull(userId, "userId must not be null");
    }

    public void restore(Long userId) {
        if (this.status != HomeworkStatus.ARCHIVED) {
            throw new BusinessException("Only archived homework can be restored, current status: " + this.status);
        }
        this.status = HomeworkStatus.DRAFT;
        this.updatedBy = Objects.requireNonNull(userId, "userId must not be null");
    }

    public void ensureEditable() {
        if (this.status == HomeworkStatus.ARCHIVED) {
            throw new BusinessException("Cannot modify archived homework");
        }
    }

    public boolean isDraft() {
        return this.status == HomeworkStatus.DRAFT;
    }

    public boolean isArchived() {
        return this.status == HomeworkStatus.ARCHIVED;
    }
}
