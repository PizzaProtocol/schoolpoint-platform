package ru.ildar.schoolpoint.systemadmin.dto;

public record CreateSystemAdminResponse(
    SystemAdminResponse admin,
    String temporaryPassword
) {
    public static CreateSystemAdminResponse withPassword(SystemAdminResponse admin, String tempPassword) {
        return new CreateSystemAdminResponse(admin, tempPassword);
    }

    public static CreateSystemAdminResponse withoutPassword(SystemAdminResponse admin) {
        return new CreateSystemAdminResponse(admin, null);
    }
}
