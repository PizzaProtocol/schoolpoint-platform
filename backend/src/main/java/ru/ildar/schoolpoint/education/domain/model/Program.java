package ru.ildar.schoolpoint.education.domain.model;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.common.entity.ContentBaseEntity;
import ru.ildar.schoolpoint.dictionary.educationsystem.entity.EducationSystemEntity;

import java.util.UUID;

/**
 * Учебная программа (Educational Program) — определяет структуру
 * образовательного содержания в рамках конкретной образовательной системы
 * ({@link EducationSystemEntity}).
 * <p>
 * Программа агрегирует {@link GradeSubject}, которые связывают предмет,
 * уровень обучения и саму программу. Через GradeSubject реализуется полная иерархия:
 * <ul>
 *   <li>Program → GradeSubject → Topic</li>
 *   <li>Topic → Lesson</li>
 *   <li>Lesson → Activity</li>
 * </ul>
 * <p>
 * Программа поддерживает версионирование и публикацию через:
 * <ul>
 *   <li>{@code currentVersion} — текущая версия (черновик)</li>
 *   <li>{@code publishedVersion} — опубликованная версия</li>
 *   <li>{@code snapshotId} — UUID снимка при публикации</li>
 * </ul>
 * <p>
 * Интеграция с CMF (Content Management Framework) через versioning,
 * snapshot и workflow состояния.
 */
@Entity
@Table(name = "program")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Program extends ContentBaseEntity {

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "education_system_id")
    private EducationSystemEntity educationSystem;

    @Column(name = "title", nullable = false, length = 255)
    private String title;

    @Column(name = "description", columnDefinition = "TEXT")
    private String description;

    @Column(name = "goals", columnDefinition = "TEXT")
    private String goals;

    @Column(name = "current_version", nullable = false)
    private Integer currentVersion = 0;

    @Column(name = "published_version")
    private Integer publishedVersion;

    @Column(name = "snapshot_id")
    private UUID snapshotId;

    public Program(EducationSystemEntity educationSystem, String title, String description, String goals, Long createdBy) {
        this.educationSystem = educationSystem;
        this.title = title;
        this.description = description;
        this.goals = goals;
        this.currentVersion = 0;
        this.createdBy = createdBy;
        this.updatedBy = createdBy;
    }

    public void changeEducationSystem(EducationSystemEntity educationSystem, Long userId) {
        this.educationSystem = educationSystem;
        this.updatedBy = userId;
    }

    public void update(String title, String description, String goals, Long updatedBy) {
        this.title = title;
        this.description = description;
        this.goals = goals;
        this.updatedBy = updatedBy;
    }

    public void incrementVersion() {
        this.currentVersion++;
    }

    public void publish(Integer version, UUID snapshotId, Long publishedBy) {
        this.publishedVersion = version;
        this.snapshotId = snapshotId;
        this.updatedBy = publishedBy;
    }

    public void unpublish(Long userId) {
        this.publishedVersion = null;
        this.snapshotId = null;
        this.updatedBy = userId;
    }
}
