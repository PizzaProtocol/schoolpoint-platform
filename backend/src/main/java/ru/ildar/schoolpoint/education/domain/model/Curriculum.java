package ru.ildar.schoolpoint.education.domain.model;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.common.entity.ContentBaseEntity;

import java.util.UUID;

/**
 * Календарно-тематическое планирование (КТП) — связывает изучение
 * определённого предмета (через {@link GradeSubject}) с конкретным уровнем обучения
 * и учебным годом.
 * <p>
 * КТП определяет:
 * <ul>
 *   <li>{@code gradeLevel} — уровень обучения (например, "10-А", "9-Б")</li>
 *   <li>{@code title} — наименование планирования</li>
 *   <li>{@code hours} — количество часов</li>
 *   <li>{@code status} — статус ({@link CurriculumStatus}): DRAFT, PUBLISHED, ARCHIVED</li>
 * </ul>
 * <p>
 * Календарно-тематическое планирование содержит иерархию учебного контента:
 * {@code Curriculum → Topic → Lesson → Activity → Question}
 * <p>
 * Вспомогательное версионирование:
 * <ul>
 *   <li>{@code publishedVersion} — версия при публикации</li>
 *   <li>{@code snapshotId} — UUID снимка стиля CMF</li>
 * </ul>
 */
@Entity
@Table(name = "curriculum", uniqueConstraints = {
    @UniqueConstraint(name = "uk_curriculum_grade_subject_grade_level", columnNames = {"grade_subject_id", "grade_level"})
})
@NamedEntityGraph(name = "Curriculum.withGradeSubject",
    attributeNodes = {
        @NamedAttributeNode(value = "gradeSubject", subgraph = "gradeSubject-details")
    },
    subgraphs = {
        @NamedSubgraph(name = "gradeSubject-details",
            attributeNodes = {
                @NamedAttributeNode("program"),
                @NamedAttributeNode("subject"),
                @NamedAttributeNode("grade")
            })
    })
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Curriculum extends ContentBaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "grade_subject_id", nullable = false)
    private GradeSubject gradeSubject;

    @Column(name = "grade_level", nullable = false, length = 50)
    private String gradeLevel;

    @Column(name = "title", nullable = false, length = 255)
    private String title;

    @Column(name = "hours")
    private Integer hours;

    @Column(name = "sort_order", nullable = false)
    private Integer sortOrder;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private CurriculumStatus status = CurriculumStatus.DRAFT;

    @Column(name = "published_version")
    private Integer publishedVersion;

    @Column(name = "snapshot_id")
    private UUID snapshotId;

    public Curriculum(GradeSubject gradeSubject, String gradeLevel, String title, Integer hours, Integer sortOrder, Long createdBy) {
        this.gradeSubject = gradeSubject;
        this.gradeLevel = gradeLevel;
        this.title = title;
        this.hours = hours;
        this.sortOrder = sortOrder;
        this.status = CurriculumStatus.DRAFT;
        this.createdBy = createdBy;
        this.updatedBy = createdBy;
    }

    public void update(String gradeLevel, String title, Integer hours, Integer sortOrder, Long updatedBy) {
        this.gradeLevel = gradeLevel;
        this.title = title;
        this.hours = hours;
        this.sortOrder = sortOrder;
        this.updatedBy = updatedBy;
    }

    public void publish(Long userId) {
        this.status = CurriculumStatus.PUBLISHED;
        this.updatedBy = userId;
    }

    public void archive(Long userId) {
        this.status = CurriculumStatus.ARCHIVED;
        this.updatedBy = userId;
    }
}
