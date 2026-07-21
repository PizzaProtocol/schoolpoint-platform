package ru.ildar.schoolpoint.authorization.security.model;

import java.util.List;

public final class AdministrativeRoles {

    public static final List<RoleCode> ALL = List.of(
        RoleCode.SYSTEM_ADMIN,
        RoleCode.ADMINISTRATOR,
        RoleCode.CONTENT_MANAGER
    );
    public static final List<RoleCode> SYSTEM_ADMINS = List.of(RoleCode.SYSTEM_ADMIN);

    private AdministrativeRoles() {
    }
}