package ru.ildar.schoolpoint.i18n.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;

@Entity
@Table(name = "i18n_translations", uniqueConstraints = {
    @UniqueConstraint(name = "uk_i18n_key_language", columnNames = {"translation_key", "language"})
})
@Getter
@Setter
@NoArgsConstructor
public class I18nTranslationEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "translation_key", nullable = false, length = 255)
    private String translationKey;

    @Column(nullable = false, length = 8)
    private String language;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String value;

    @Column(name = "created_by")
    private Long createdBy;

    @Column(name = "updated_by")
    private Long updatedBy;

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
}
