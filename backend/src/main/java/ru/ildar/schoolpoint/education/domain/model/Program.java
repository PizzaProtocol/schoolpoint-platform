package ru.ildar.schoolpoint.education.domain.model;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.common.entity.ContentBaseEntity;
import ru.ildar.schoolpoint.dictionary.educationsystem.entity.EducationSystemEntity;

import java.util.UUID;

/**
 * Учебная программа (Educational Program) — Aggregate Root, определяющий структуру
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
 * <b>Жизненный цикл:</b>
 * <pre>
 *   NEW (currentVersion=1, publishedVersion=null)
 *     ↓ publish()
 *   PUBLISHED (currentVersion=N, publishedVersion=N)
 *     ↓ archive()
 *   ARCHIVED (publishedVersion=null, snapshotId=null)
 *     ↓ restore()
 *   PUBLISHED (восстановлен)
 *     ↓ delete()
 *   DELETED (isDeleted=true)
 * </pre>
 * <p>
 * <b>Инварианты:</b>
 * <ul>
 *   <li>Архивированная программа не может быть опубликована</li>
 *   <li>Архивированная программа не может быть изменена</li>
 *   <li>Архивирование автоматически снимает публикацию</li>
 *   <li>Каждое сохранение увеличивает currentVersion</li>
 *   <li>Публикация НЕ увеличивает версию: publishedVersion = currentVersion</li>
 *   <li>publishedVersion всегда <= currentVersion</li>
 * </ul>
 * <p>
 * <b>Версионирование:</b>
 * <ul>
 *   <li>{@code currentVersion = 1} — начальная версия черновика</li>
 *   <li>{@code currentVersion} увеличивается при каждом сохранении</li>
 *   <li>{@code publishedVersion} — версия, зафиксированная последней публикацией</li>
 *   <li>{@code snapshotId} — UUID снимка CMF (опционально)</li>
 * </ul>
 */
@Entity
@Table(name = "program")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Program extends ContentBaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "education_system_id", nullable = false)
    private EducationSystemEntity educationSystem;

    @Column(name = "title", nullable = false, length = 255)
    private String title;

    @Column(name = "code", length = 50)
    private String code;

    @Column(name = "description", columnDefinition = "TEXT")
    private String description;

    @Column(name = "goals", columnDefinition = "TEXT")
    private String goals;

    @Column(name = "current_version", nullable = false)
    private Integer currentVersion = 1;

    @Column(name = "published_version")
    private Integer publishedVersion;

    @Column(name = "snapshot_id")
    private UUID snapshotId;

    @Column(name = "is_archived", nullable = false)
    private Boolean isArchived = false;

    public Program(EducationSystemEntity educationSystem, String title, String code, String description, String goals, Long createdBy) {
        this.educationSystem = educationSystem;
        this.title = title;
        this.code = code;
        this.description = description;
        this.goals = goals;
        this.currentVersion = 1;
        this.createdBy = createdBy;
        this.updatedBy = createdBy;
    }

    /**
     * Обновление содержания программы.
     * <p>
     * Запрещено для архивированной программы.
     * Каждое сохранение увеличивает currentVersion.
     *
     * @throws IllegalStateException если программа архивирована
     */
    public void update(String title, String code, String description, String goals, Long updatedBy) {
        if (isArchived()) {
            throw new IllegalStateException("Cannot update archived program");
        }
        this.title = title;
        this.code = code;
        this.description = description;
        this.goals = goals;
        this.updatedBy = updatedBy;
        this.currentVersion++;
    }

    /**
     * Смена образовательной системы.
     * <p>
     * Запрещено для архивированной программы.
     * Каждое сохранение увеличивает currentVersion.
     *
     * @throws IllegalStateException если программа архивирована
     */
    public void changeEducationSystem(EducationSystemEntity educationSystem, Long userId) {
        if (isArchived()) {
            throw new IllegalStateException("Cannot change education system of archived program");
        }
        this.educationSystem = educationSystem;
        this.updatedBy = userId;
        this.currentVersion++;
    }

    /**
     * Публикация программы.
     * <p>
     * Публикация НЕ увеличивает версию: publishedVersion = currentVersion.
     * Инварианты:
     * <ul>
     *   <li>Программа не может быть архивирована</li>
     *   <li>Программа не может быть удалена</li>
     * </ul>
     *
     * @param snapshotId UUID снимка CMF (опционально, допускается null при отсутствии интеграции)
     * @param publishedBy ID пользователя, выполняющего публикацию
     * @throws IllegalStateException если программа архивирована или удалена
     */
    public void publish(UUID snapshotId, Long publishedBy) {
        if (isArchived()) {
            throw new IllegalStateException("Cannot publish archived program");
        }
        if (isDeleted()) {
            throw new IllegalStateException("Cannot publish deleted program");
        }
        this.publishedVersion = this.currentVersion;
        this.snapshotId = snapshotId;
        this.updatedBy = publishedBy;
    }

    /**
     * Снятие публикации.
     * <p>
     * Очищает publishedVersion и snapshotId.
     *
     * @param userId ID пользователя
     */
    public void unpublish(Long userId) {
        this.publishedVersion = null;
        this.snapshotId = null;
        this.updatedBy = userId;
    }

    /**
     * Архивирование программы.
     * <p>
     * Архивирование автоматически снимает публикацию (publishedVersion → null, snapshotId → null).
     * Это осознанное бизнес-решение: архивированная программа не может иметь опубликованную версию.
     *
     * @param userId ID пользователя
     */
    public void archive(Long userId) {
        this.isArchived = true;
        this.publishedVersion = null;
        this.snapshotId = null;
        this.updatedBy = userId;
    }

    /**
     * Восстановление программы из архива или soft delete.
     * <p>
     * Если программа была удалена (isDeleted=true) — восстанавливает.
     * Если программа была заархивирована (isArchived=true) — снимает архив.
     * Оба состояния могут быть сняты одновременно.
     *
     * @param userId ID пользователя
     */
    public void restore(Long userId) {
        if (Boolean.TRUE.equals(this.isDeleted)) {
            this.isDeleted = false;
            this.deletedAt = null;
        }
        this.isArchived = false;
        this.updatedBy = userId;
    }

    public boolean isArchived() {
        return Boolean.TRUE.equals(isArchived);
    }

    public boolean isPublished() {
        return publishedVersion != null;
    }
}
