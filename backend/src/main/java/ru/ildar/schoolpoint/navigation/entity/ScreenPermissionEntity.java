package ru.ildar.schoolpoint.navigation.entity;

import jakarta.persistence.*;
import lombok.*;
import ru.ildar.schoolpoint.authorization.security.entity.PermissionEntity;

import java.time.Instant;
import java.util.Objects;

@Entity
@Table(name = "screen_permissions", uniqueConstraints = {
    @UniqueConstraint(
        name = "uk_screen_permissions_screen_permission",
        columnNames = {"screen_id", "permission_id"}
    )
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ScreenPermissionEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "screen_id", nullable = false,
                foreignKey = @ForeignKey(name = "fk_screen_permissions_screen"))
    private ScreenEntity screen;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "permission_id", nullable = false,
                foreignKey = @ForeignKey(name = "fk_screen_permissions_permission"))
    private PermissionEntity permission;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    protected void onCreate() {
        createdAt = Instant.now();
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof ScreenPermissionEntity that)) return false;
        return id != null && Objects.equals(id, that.id);
    }

    @Override
    public int hashCode() {
        return getClass().hashCode();
    }
}
