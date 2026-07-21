package ru.ildar.schoolpoint.navigation.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;

@Entity
@Table(name = "navigation_version")
@Getter
@Setter
@NoArgsConstructor
public class NavigationVersionEntity {

    @Id
    @Column(name = "single_row_id")
    private Boolean id;

    @Column(nullable = false)
    private Long version;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;
}
