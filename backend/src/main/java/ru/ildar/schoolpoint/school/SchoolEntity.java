package ru.ildar.schoolpoint.school;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.common.entity.ContentBaseEntity;
import ru.ildar.schoolpoint.dictionary.educationsystem.entity.EducationSystemEntity;
import ru.ildar.schoolpoint.education.application.mapper.EducationSystemMapper;
import ru.ildar.schoolpoint.education.domain.model.AcademicOrganization;
import ru.ildar.schoolpoint.education.domain.model.EducationSystem;
import ru.ildar.schoolpoint.organization.domain.model.Organization;

import java.util.Objects;

/**
 * School aggregate root.
 *
 * <p>A school always belongs to an {@link Organization}, which in turn
 * belongs to a {@link ru.ildar.schoolpoint.tenant.TenantEntity}.
 * The education system is mandatory — every school knows which
 * education system it follows.
 *
 * <p>The {@link #educationSystem} assigned to a school must be permitted
 * for the tenant through {@link ru.ildar.schoolpoint.tenant.TenantEducationSystemEntity}.
 * This invariant is validated at the service layer, not by the entity itself.
 *
 * <p>Invariant: school.organization.tenant must exist (not enforced at DB level,
 * enforced at service layer).
 */
@Entity(name = "SchoolEntity")
@Table(name = "schools")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class SchoolEntity extends ContentBaseEntity implements AcademicOrganization {

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "organization_id", nullable = false)
    private Organization organization;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "education_system_id", nullable = false)
    private EducationSystemEntity educationSystem;

    @NotBlank
    @Size(max = 200)
    @Column(nullable = false, length = 200)
    private String name;

    @Size(max = 50)
    @Column(length = 50)
    private String code;

    @Column(columnDefinition = "TEXT")
    private String address;

    @Size(max = 50)
    @Column(length = 50)
    private String phone;

    @Size(max = 255)
    @Column(length = 255)
    private String email;

    @Size(max = 64)
    @Column(length = 64)
    private String timezone;

    @Size(max = 10)
    @Column(length = 10)
    private String locale;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private SchoolStatus status = SchoolStatus.ACTIVE;

    @Override
    public EducationSystem getDefaultEducationSystem() {
        return educationSystem != null
                ? EducationSystemMapper.toDomain(educationSystem)
                : null;
    }

    public SchoolEntity(Organization organization, EducationSystemEntity educationSystem,
                        String name, String code, String address, String phone, String email,
                        String timezone, String locale, Long createdBy) {
        this.organization = Objects.requireNonNull(organization, "organization must not be null");
        this.educationSystem = Objects.requireNonNull(educationSystem, "educationSystem must not be null");
        this.name = Objects.requireNonNull(name, "name must not be null");
        this.code = code;
        this.address = address;
        this.phone = phone;
        this.email = email;
        this.timezone = timezone;
        this.locale = locale;
        this.status = SchoolStatus.ACTIVE;
        this.createdBy = Objects.requireNonNull(createdBy, "createdBy must not be null");
        this.updatedBy = this.createdBy;
    }

    public void update(String name, String code, String address, String phone, String email,
                       String timezone, String locale, EducationSystemEntity educationSystem,
                       Long updatedBy) {
        this.name = Objects.requireNonNull(name, "name must not be null");
        this.code = code;
        this.address = address;
        this.phone = phone;
        this.email = email;
        this.timezone = timezone;
        this.locale = locale;
        if (educationSystem != null) {
            this.educationSystem = educationSystem;
        }
        this.updatedBy = Objects.requireNonNull(updatedBy, "updatedBy must not be null");
    }

    public void archive(Long userId) {
        Objects.requireNonNull(userId, "userId must not be null");
        if (this.status == SchoolStatus.ACTIVE || this.status == SchoolStatus.INACTIVE) {
            this.status = SchoolStatus.ARCHIVED;
            this.updatedBy = userId;
        }
    }

    public void activate(Long userId) {
        Objects.requireNonNull(userId, "userId must not be null");
        if (this.status != SchoolStatus.ACTIVE) {
            this.status = SchoolStatus.ACTIVE;
            this.updatedBy = userId;
        }
    }

    public void deactivate(Long userId) {
        Objects.requireNonNull(userId, "userId must not be null");
        if (this.status == SchoolStatus.ACTIVE) {
            this.status = SchoolStatus.INACTIVE;
            this.updatedBy = userId;
        }
    }


}
