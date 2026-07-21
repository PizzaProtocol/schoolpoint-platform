package ru.ildar.schoolpoint.cmf.domain.valueobject;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.cmf.domain.enums.OwnerType;

@Embeddable
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Ownership {

    @Column(name = "author_id", nullable = false)
    private Long authorId;

    @Column(name = "publisher_id")
    private Long publisherId;

    @Enumerated(EnumType.STRING)
    @Column(name = "owner_type", length = 30)
    private OwnerType ownerType;

    @Column(name = "owner_id")
    private Long ownerId;

    public Ownership(Long authorId) {
        if (authorId == null) {
            throw new IllegalArgumentException("AuthorId cannot be null");
        }
        this.authorId = authorId;
    }

    public void setPublisher(Long publisherId) {
        this.publisherId = publisherId;
    }

    public void setOwner(OwnerType ownerType, Long ownerId) {
        this.ownerType = ownerType;
        this.ownerId = ownerId;
    }
}
