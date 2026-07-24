package ru.ildar.schoolpoint.tenant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.common.entity.ContentBaseEntity;

import java.util.Locale;
import java.util.Objects;

@Entity(name = "TenantEntity")
@Table(name = "tenants")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class TenantEntity extends ContentBaseEntity {

    @NotBlank
    @Size(max = 50)
    @Column(nullable = false, length = 50, unique = true)
    private String code;

    @NotBlank
    @Size(max = 200)
    @Column(nullable = false, length = 200)
    private String name;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Size(max = 3)
    @Column(name = "country_code", length = 3)
    private String countryCode;

    @Size(max = 64)
    @Column(length = 64)
    private String timezone;

    @Size(max = 10)
    @Column(length = 10)
    private String locale;

    @Size(max = 10)
    @Column(length = 10)
    private String language;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private TenantStatus status = TenantStatus.ACTIVE;

    public TenantEntity(String code, String name, String description,
                        String countryCode, String timezone, String locale,
                        String language, Long createdBy) {
        this.code = Objects.requireNonNull(code, "code must not be null").toUpperCase(Locale.ROOT);
        this.name = Objects.requireNonNull(name, "name must not be null");
        this.description = description;
        this.countryCode = countryCode;
        this.timezone = timezone;
        this.locale = locale;
        this.language = language;
        this.status = TenantStatus.ACTIVE;
        this.createdBy = Objects.requireNonNull(createdBy, "createdBy must not be null");
        this.updatedBy = this.createdBy;
    }

    public void update(String name, String description, String countryCode,
                       String timezone, String locale, String language, Long updatedBy) {
        this.name = name;
        this.description = description;
        this.countryCode = countryCode;
        this.timezone = timezone;
        this.locale = locale;
        this.language = language;
        this.updatedBy = Objects.requireNonNull(updatedBy, "updatedBy must not be null");
    }

    public void archive(Long userId) {
        if (this.status == TenantStatus.ACTIVE) {
            this.status = TenantStatus.ARCHIVED;
            this.updatedBy = userId;
        }
    }

    public void activate(Long userId) {
        if (this.status == TenantStatus.ARCHIVED) {
            this.status = TenantStatus.ACTIVE;
            this.updatedBy = userId;
        }
    }
}
