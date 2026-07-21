package ru.ildar.schoolpoint.authorization.security.model;

/**
 * Canonical system roles for the SchoolPoint PBAC model.
 *
 * <p>Each value carries a flag indicating whether an email address is
 * mandatory for users assigned this role. The flag is set at enum creation
 * time and is the single source of truth for email requirements.
 */
public enum RoleCode {
    SYSTEM_ADMIN(true, "role.system_admin.name", "role.system_admin.description"),
    ADMINISTRATOR(true, "role.administrator.name", "role.administrator.description"),
    CONTENT_MANAGER(true, "role.content_manager.name", "role.content_manager.description"),
    TEACHER(true, "role.teacher.name", "role.teacher.description"),
    STUDENT(false, "role.student.name", "role.student.description"),
    PARENT(true, "role.parent.name", "role.parent.description");

    private final boolean emailRequired;
    private final String nameKey;
    private final String descriptionKey;

    RoleCode(boolean emailRequired, String nameKey, String descriptionKey) {
        this.emailRequired = emailRequired;
        this.nameKey = nameKey;
        this.descriptionKey = descriptionKey;
    }

    public boolean requiresEmail() {
        return emailRequired;
    }

    public String getNameKey() {
        return nameKey;
    }

    public String getDescriptionKey() {
        return descriptionKey;
    }
}
