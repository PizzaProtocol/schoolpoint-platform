package ru.ildar.schoolpoint.cmf.domain.valueobject;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.cmf.domain.enums.VisibilityScope;

@Embeddable
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Visibility {

    @Enumerated(EnumType.STRING)
    @Column(name = "visibility_scope", nullable = false, length = 30)
    private VisibilityScope scope = VisibilityScope.PRIVATE;

    public Visibility(VisibilityScope scope) {
        if (scope == null) {
            throw new IllegalArgumentException("VisibilityScope cannot be null");
        }
        this.scope = scope;
    }

    public void changeScope(VisibilityScope newScope) {
        if (newScope == null) {
            throw new IllegalArgumentException("VisibilityScope cannot be null");
        }
        this.scope = newScope;
    }
}
