package ru.ildar.schoolpoint.authorization.security.entity;

import jakarta.persistence.*;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.*;
import ru.ildar.schoolpoint.authorization.security.model.PermissionCategory;
import ru.ildar.schoolpoint.authorization.security.model.PermissionDomain;

import java.time.Instant;
import java.util.Objects;

/**
 * Permission catalog entry.
 *
 * <p>Each permission represents a single unit of access control.
 * The {@code code} field is the stable technical identifier used for
 * authorization checks — it never changes.
 *
 * <p>Display fields ({@code name}, {@code shortDescription},
 * {@code longDescription}) are pre-populated in Russian for the
 * educational platform audience.
 */
@Entity
@Table(name = "permissions")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PermissionEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @NotBlank(message = "Permission code is required")
    @Size(max = 100, message = "Permission code must not exceed 100 characters")
    @Column(name = "code", nullable = false, unique = true, length = 100)
    private String code;

    @NotBlank(message = "Permission name is required")
    @Size(max = 255, message = "Permission name must not exceed 255 characters")
    @Column(name = "name", nullable = false, length = 255)
    private String name;

    @NotBlank(message = "Permission short description is required")
    @Size(max = 500, message = "Permission short description must not exceed 500 characters")
    @Column(name = "short_description", nullable = false, length = 500)
    private String shortDescription;

    @NotBlank(message = "Permission long description is required")
    @Column(name = "long_description", columnDefinition = "TEXT", nullable = false)
    private String longDescription;

    @Enumerated(EnumType.STRING)
    @Column(name = "category", nullable = false, length = 100)
    private PermissionCategory category;

    @Enumerated(EnumType.STRING)
    @Column(name = "domain", nullable = false, length = 100)
    private PermissionDomain domain;

    @Column(name = "active", nullable = false)
    private boolean active;

    @Column(name = "assignable", nullable = false)
    private boolean assignable;

    @Column(name = "deprecated", nullable = false)
    private boolean deprecated;

    @Size(max = 100, message = "Replacement permission code must not exceed 100 characters")
    @Column(name = "replacement_permission_code", length = 100)
    private String replacementPermissionCode;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    protected void onCreate() {
        createdAt = Instant.now();
        updatedAt = Instant.now();
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = Instant.now();
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof PermissionEntity that)) return false;
        return id != null && Objects.equals(id, that.id);
    }

    @Override
    public int hashCode() {
        return getClass().hashCode();
    }
}
