package ru.ildar.schoolpoint.cmf.domain.valueobject;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.cmf.domain.enums.ContentType;

@Embeddable
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class ContentReference {

    @Enumerated(EnumType.STRING)
    @Column(name = "content_type", nullable = false, length = 50)
    private ContentType contentType;

    @Column(name = "content_id", nullable = false)
    private Long contentId;

    public ContentReference(ContentType contentType, Long contentId) {
        if (contentType == null) {
            throw new IllegalArgumentException("ContentType cannot be null");
        }
        if (contentId == null) {
            throw new IllegalArgumentException("ContentId cannot be null");
        }
        this.contentType = contentType;
        this.contentId = contentId;
    }
}
