package ru.ildar.schoolpoint.user.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import ru.ildar.schoolpoint.authorization.security.entity.RoleEntity;
import ru.ildar.schoolpoint.common.entity.BaseEntity;
import ru.ildar.schoolpoint.tenant.TenantEntity;

import java.time.Instant;
import java.util.Objects;

@Entity
@Getter
@NoArgsConstructor
@Table(name = "users")
public class UserEntity extends BaseEntity {

    @Column(name = "username", unique = true, length = 50)
    private String username;

    @Column(name = "email", unique = true, length = 255)
    private String email;

    @Column(name = "password_hash", length = 255)
    private String passwordHash;

    @Column(name = "display_name", length = 255)
    private String displayName;

    @Column(name = "first_name", length = 255)
    private String firstName;

    @Column(name = "last_name", length = 255)
    private String lastName;

    @Enumerated(EnumType.STRING)
    @Column(name = "gender", length = 20)
    private Gender gender;

    @Column(name = "avatar_url", length = 1000)
    private String avatarUrl;

    @Setter
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "role_id")
    private RoleEntity role;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 50)
    private UserStatus status;

    @Column(name = "token_version", nullable = false)
    private Long tokenVersion = 0L;

    @Column(name = "must_change_password", nullable = false)
    private boolean mustChangePassword;

    @Setter
    @Column(name = "email_verified", nullable = false)
    private boolean emailVerified;

    @Setter
    @Column(name = "email_verification_token", length = 255)
    private String emailVerificationToken;

    @Setter
    @Column(name = "email_verification_expires_at")
    private Instant emailVerificationExpiresAt;

    @Setter
    @Column(name = "email_verified_at")
    private Instant emailVerifiedAt;

    @Setter
    @Column(name = "password_reset_token", length = 255)
    private String passwordResetToken;

    @Setter
    @Column(name = "password_reset_token_expires_at")
    private Instant passwordResetTokenExpiresAt;

    @Column(name = "last_login_at")
    private Instant lastLoginAt;

    @Column(name = "last_login_ip", length = 45)
    private String lastLoginIp;

    @Column(name = "deleted_at")
    private Instant deletedAt;

    @Column(name = "password_changed_at")
    private Instant passwordChangedAt;

    @Setter(AccessLevel.NONE)
    @Column(name = "status_changed_at")
    private Instant statusChangedAt;

    @Setter(AccessLevel.NONE)
    @Column(name = "status_changed_by_username", length = 255)
    private String statusChangedBy;

    @Column(name = "bootstrap_account", nullable = false)
    private boolean bootstrapAccount;

    @Column(name = "tenant_id", insertable = false, updatable = false)
    private Long tenantId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "tenant_id")
    private TenantEntity tenant;

    public Long getTenantId() {
        return tenantId;
    }

    public UserEntity(String username, String email, String passwordHash, String displayName,
                      Gender gender, String avatarUrl, CreationAttributes attributes) {
        this.username = username;
        this.email = email;
        this.passwordHash = passwordHash;
        this.displayName = displayName;
        this.gender = gender;
        this.avatarUrl = avatarUrl;
        this.status = attributes.initialStatus();
        this.mustChangePassword = attributes.mustChangePassword();
        this.emailVerified = email == null || attributes.initialStatus() != UserStatus.PENDING_EMAIL_VERIFICATION;
        this.tokenVersion = 0L;
        this.bootstrapAccount = attributes.bootstrapAccount();
        this.statusChangedAt = attributes.timestamp();
    }

    public boolean canLogin() {
        return status == UserStatus.ACTIVE;
    }

    public boolean isBlocked() {
        return status == UserStatus.BLOCKED;
    }

    public boolean isDeleted() {
        return deletedAt != null;
    }

    public boolean isBootstrapAccount() {
        return bootstrapAccount;
    }

    public void recordSuccessfulLogin(Instant timestamp, String clientIp) {
        this.lastLoginAt = Objects.requireNonNull(timestamp, "timestamp must not be null");
        this.lastLoginIp = clientIp;
    }

    public void updatePassword(String newPasswordHash, Instant timestamp) {
        Objects.requireNonNull(newPasswordHash, "passwordHash must not be null");
        changePassword(newPasswordHash, false, timestamp);
    }

    public void adminResetPassword(String newPasswordHash, Instant timestamp) {
        Objects.requireNonNull(newPasswordHash, "passwordHash must not be null");
        changePassword(newPasswordHash, true, timestamp);
    }

    private void changePassword(String newPasswordHash, boolean requireChange, Instant timestamp) {
        this.passwordHash = Objects.requireNonNull(newPasswordHash, "passwordHash must not be null");
        this.tokenVersion = tokenVersion == null ? 1L : tokenVersion + 1;
        this.mustChangePassword = requireChange;
        this.passwordChangedAt = Objects.requireNonNull(timestamp, "timestamp must not be null");
    }

    public void requirePasswordChange() {
        this.mustChangePassword = true;
    }

    public void updateEmail(String newEmail) {
        this.email = Objects.requireNonNull(newEmail, "email must not be null");
        this.emailVerified = false;
        this.emailVerificationToken = null;
        this.emailVerificationExpiresAt = null;
        this.emailVerifiedAt = null;
    }

    public ProfileUpdateResult updatePersonalInfo(String displayName, String email, Gender gender,
                                                  String avatarUrl, String firstName, String lastName) {
        java.util.ArrayList<String> changed = new java.util.ArrayList<>();
        if (displayName != null && !Objects.equals(this.displayName, displayName)) {
            this.displayName = displayName;
            changed.add("displayName");
        }
        if (email != null && !Objects.equals(this.email, email)) {
            updateEmail(email);
            changed.add("email");
        }
        if (gender != null && this.gender != gender) {
            this.gender = gender;
            changed.add("gender");
        }
        if (avatarUrl != null && !Objects.equals(this.avatarUrl, avatarUrl)) {
            this.avatarUrl = avatarUrl;
            changed.add("avatarUrl");
        }
        if (firstName != null && !Objects.equals(this.firstName, firstName)) {
            this.firstName = firstName;
            changed.add("firstName");
        }
        if (lastName != null && !Objects.equals(this.lastName, lastName)) {
            this.lastName = lastName;
            changed.add("lastName");
        }
        return new ProfileUpdateResult(changed);
    }

    public void transitionTo(UserStatus newStatus, StatusMetadata metadata) {
        Objects.requireNonNull(newStatus, "newStatus");
        Objects.requireNonNull(metadata, "metadata");
        this.status = newStatus;
        this.statusChangedAt = metadata.transitionedAt();
        this.statusChangedBy = metadata.operatorUsername();
        if (newStatus == UserStatus.DELETED) {
            this.deletedAt = metadata.transitionedAt();
        } else if (newStatus == UserStatus.ACTIVE && this.deletedAt != null) {
            this.deletedAt = null;
        }
    }

    public void assignTenant(TenantEntity tenant) {
        this.tenant = Objects.requireNonNull(tenant, "tenant must not be null");
        this.tenantId = tenant.getId();
    }
}
