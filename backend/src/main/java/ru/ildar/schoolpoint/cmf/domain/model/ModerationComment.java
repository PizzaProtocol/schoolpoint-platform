package ru.ildar.schoolpoint.cmf.domain.model;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.Instant;

@Entity
@Table(name = "moderation_comment")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class ModerationComment {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "moderation_task_id", nullable = false)
    private Long moderationTaskId;

    @Column(name = "author_id", nullable = false)
    private Long authorId;

    @Column(name = "text", nullable = false, columnDefinition = "TEXT")
    private String text;

    @Column(name = "parent_comment_id")
    private Long parentCommentId;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    public ModerationComment(Long moderationTaskId, Long authorId, String text, Long parentCommentId) {
        this.moderationTaskId = moderationTaskId;
        this.authorId = authorId;
        this.text = text;
        this.parentCommentId = parentCommentId;
        this.createdAt = Instant.now();
    }
}
