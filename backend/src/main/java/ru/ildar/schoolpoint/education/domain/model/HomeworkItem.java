package ru.ildar.schoolpoint.education.domain.model;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.common.entity.ContentBaseEntity;
import ru.ildar.schoolpoint.assessment.domain.QuizEntity;

import java.util.Objects;

@Entity
@Table(name = "homework_item")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class HomeworkItem extends ContentBaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "homework_id", nullable = false)
    private Homework homework;

    @Enumerated(EnumType.STRING)
    @Column(name = "item_type", nullable = false, length = 20)
    private HomeworkItemType itemType;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "exercise_id")
    private Activity exercise;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "test_id")
    private QuizEntity test;

    @Column(name = "sort_order", nullable = false)
    private Integer sortOrder;

    public HomeworkItem(Homework homework, Activity exercise, Integer sortOrder, Long createdBy) {
        this.homework = Objects.requireNonNull(homework, "homework must not be null");
        this.itemType = HomeworkItemType.EXERCISE;
        this.exercise = Objects.requireNonNull(exercise, "exercise must not be null");
        this.test = null;
        this.sortOrder = Objects.requireNonNull(sortOrder, "sortOrder must not be null");
        this.createdBy = createdBy;
        this.updatedBy = createdBy;
    }

    public HomeworkItem(Homework homework, QuizEntity test, Integer sortOrder, Long createdBy) {
        this.homework = Objects.requireNonNull(homework, "homework must not be null");
        this.itemType = HomeworkItemType.TEST;
        this.exercise = null;
        this.test = Objects.requireNonNull(test, "test must not be null");
        this.sortOrder = Objects.requireNonNull(sortOrder, "sortOrder must not be null");
        this.createdBy = createdBy;
        this.updatedBy = createdBy;
    }

    public void applySortOrder(Integer sortOrder, Long updatedBy) {
        this.sortOrder = sortOrder;
        this.updatedBy = updatedBy;
    }
}
