package ru.ildar.schoolpoint.education.application.dto;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Non-blocking publish diagnostic. A warning is returned alongside a
 * successful publish and must never turn the publish into an error.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class LessonPublishWarning {

    /** Stable machine-readable code, e.g. YOUTUBE_NOT_EMBEDDABLE. */
    private String code;
    /** Related document block id, when the warning is block-scoped. */
    private String blockId;
    /** Human-readable explanation. */
    private String message;
}
