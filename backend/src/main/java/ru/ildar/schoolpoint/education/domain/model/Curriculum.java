package ru.ildar.schoolpoint.education.domain.model;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.common.entity.ContentBaseEntity;

import java.util.UUID;

/**
 * Curriculum — абстрактная доменная сущность, определяющая структуру
 * изучения предмета в рамках конкретного {@link ProgramGradeSubject}.
 * <p>
 * Curriculum НЕ является КТП. Это абстракция, которая может быть реализована
 * по-разному в зависимости от образовательной системы:
 * <ul>
 *   <li>ФГОС: Календарно-тематическое планирование</li>
 *   <li>Cambridge: Scheme of Work</li>
 *   <li>IB: Unit Plan</li>
 *   <li>US: Curriculum Map</li>
 * </ul>
 * <p>
 * Иерархия контента:
 * {@code Curriculum → Topic → Lesson → Activity}
 * <p>
 * Версионирование:
 * <ul>
 *   <li>{@code currentVersion} — начинается с 1, увеличивается при каждом сохранении</li>
 *   <li>{@code publishedVersion} — NULL или 1..currentVersion, фиксируется при публикации</li>
 *   <li>{@code snapshotId} — UUID снимка CMF, создаётся при публикации</li>
 * </ul>
 */
@Entity
@Table(name = "curriculum")
@NamedEntityGraph(name = "Curriculum.withProgramGradeSubject",
    attributeNodes = {
        @NamedAttributeNode(value = "programGradeSubject", subgraph = "pgs-details")
    },
    subgraphs = {
        @NamedSubgraph(name = "pgs-details",
            attributeNodes = {
                @NamedAttributeNode("programGrade"),
                @NamedAttributeNode("subject")
            })
    })
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Curriculum extends ContentBaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "program_grade_subject_id", nullable = false)
    private ProgramGradeSubject programGradeSubject;

    @Column(name = "title", nullable = false, length = 255)
    private String title;

    @Column(name = "hours")
    private Integer hours;

    @Column(name = "sort_order", nullable = false)
    private Integer sortOrder;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private CurriculumStatus status = CurriculumStatus.DRAFT;

    @Column(name = "current_version", nullable = false)
    private Integer currentVersion = 1;

    @Column(name = "published_version")
    private Integer publishedVersion;

    @Column(name = "snapshot_id")
    private UUID snapshotId;

    public Curriculum(ProgramGradeSubject programGradeSubject, String title, Integer hours, Integer sortOrder, Long createdBy) {
        this.programGradeSubject = programGradeSubject;
        this.title = title;
        this.hours = hours;
        this.sortOrder = sortOrder;
        this.status = CurriculumStatus.DRAFT;
        this.currentVersion = 1;
        this.createdBy = createdBy;
        this.updatedBy = createdBy;
    }

    public void update(String title, Integer hours, Integer sortOrder, Long updatedBy) {
        this.title = title;
        this.hours = hours;
        this.sortOrder = sortOrder;
        this.updatedBy = updatedBy;
        this.currentVersion++;
    }

    /**
     * Публикация curriculum.
     * <p>
     * Публикация НЕ увеличивает версию: publishedVersion = currentVersion,
     * создаётся новый snapshotId.
     */
    public void publish(Long userId) {
        this.status = CurriculumStatus.PUBLISHED;
        this.publishedVersion = this.currentVersion;
        this.snapshotId = UUID.randomUUID();
        this.updatedBy = userId;
    }

    public void archive(Long userId) {
        this.status = CurriculumStatus.ARCHIVED;
        this.updatedBy = userId;
    }
}
