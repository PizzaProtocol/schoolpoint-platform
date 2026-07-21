package ru.ildar.schoolpoint.cmf.application.dto;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import ru.ildar.schoolpoint.cmf.domain.enums.ContentType;
import ru.ildar.schoolpoint.cmf.domain.enums.VisibilityScope;
import ru.ildar.schoolpoint.cmf.domain.enums.WorkflowStatus;

import java.time.Instant;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class DraftResponse {

    private Long id;
    private ContentType contentType;
    private Long contentId;
    private WorkflowStatus workflowStatus;
    private Long authorId;
    private Long publisherId;
    private VisibilityScope visibilityScope;
    private String contentData;
    private Instant lastTransitionAt;
    private Instant createdAt;
    private Instant updatedAt;
    private Long version;
}
