package ru.ildar.schoolpoint.cmf.application.dto;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.cmf.domain.enums.ContentType;
import ru.ildar.schoolpoint.cmf.domain.enums.ModerationStatus;

import java.time.Instant;
import java.util.List;

@Getter
@NoArgsConstructor
@AllArgsConstructor
public class ModerationTaskResponse {

    private Long id;
    private Long draftId;
    private ContentType contentType;
    private ModerationStatus status;
    private Long reviewerId;
    private Instant assignedAt;
    private Long assignedById;
    private Instant completedAt;
    private List<DecisionResponse> decisions;
    private List<CommentResponse> comments;
    private Instant createdAt;
    private Instant updatedAt;
    private Long version;

    @Getter
    @NoArgsConstructor
    @AllArgsConstructor
    public static class DecisionResponse {
        private Long id;
        private Long reviewerId;
        private String decision;
        private String comment;
        private Instant timestamp;
    }

    @Getter
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CommentResponse {
        private Long id;
        private Long authorId;
        private String text;
        private Long parentCommentId;
        private Instant createdAt;
    }
}
