package ru.ildar.schoolpoint.education.domain.model;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.persistence.AttributeOverride;
import jakarta.persistence.AttributeOverrides;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import ru.ildar.schoolpoint.common.entity.ContentBaseEntity;

import java.util.Objects;

/**
 * Версионированный структурированный документ урока (RFC: LESSON_DOCUMENT_RFC).
 * <p>
 * Семантики версий разделены (колонка {@code version} базовой сущности
 * перекрыта на {@code lock_version}):
 * <ul>
 *   <li>{@code documentVersion} — версия содержимого, +1 на каждый save;</li>
 *   <li>{@code lockVersion} — optimistic locking (JPA {@code @Version});</li>
 *   <li>{@code schemaVersion} — версия формата SchoolPoint Document AST.</li>
 * </ul>
 * Инварианты:
 * <ul>
 *   <li>DRAFT: одна активная mutable-строка на урок;</li>
 *   <li>PUBLISHED: immutable снапшот, обновление запрещено на уровне сервиса.</li>
 * </ul>
 */
@Entity
@Table(name = "lesson_document")
@AttributeOverrides({
        @AttributeOverride(name = "version", column = @Column(name = "lock_version", nullable = false))
})
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class LessonDocument extends ContentBaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "lesson_id", nullable = false)
    private Lesson lesson;

    @Column(name = "document_version", nullable = false)
    private Integer documentVersion;

    @Column(name = "schema_version", nullable = false)
    private Integer schemaVersion;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private LessonDocumentStatus status;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "content", nullable = false)
    private JsonNode content;

    public LessonDocument(Lesson lesson, Integer documentVersion, Integer schemaVersion,
                          LessonDocumentStatus status, JsonNode content, Long userId) {
        this.lesson = Objects.requireNonNull(lesson, "lesson must not be null");
        this.documentVersion = Objects.requireNonNull(documentVersion, "documentVersion must not be null");
        this.schemaVersion = Objects.requireNonNull(schemaVersion, "schemaVersion must not be null");
        this.status = Objects.requireNonNull(status, "status must not be null");
        this.content = Objects.requireNonNull(content, "content must not be null");
        this.createdBy = Objects.requireNonNull(userId, "userId must not be null");
        this.updatedBy = userId;
    }

    /**
     * Обновление содержимого черновика: версия документа увеличивается,
     * optimistic locking выполняется через {@code lockVersion} (@Version).
     */
    public void replaceContent(JsonNode newContent, Long userId) {
        Objects.requireNonNull(newContent, "content must not be null");
        if (this.status != LessonDocumentStatus.DRAFT) {
            throw new IllegalStateException("Published document is immutable: " + this.status);
        }
        this.content = newContent;
        this.documentVersion = this.documentVersion + 1;
        this.updatedBy = Objects.requireNonNull(userId, "userId must not be null");
    }

    public boolean isPublished() {
        return this.status == LessonDocumentStatus.PUBLISHED;
    }

    public boolean isDraft() {
        return this.status == LessonDocumentStatus.DRAFT;
    }

    public Long lockVersion() {
        return getVersion();
    }
}