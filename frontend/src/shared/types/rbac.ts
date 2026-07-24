export const Role = {
  SYSTEM_ADMIN: "SYSTEM_ADMIN",
  TENANT_ADMIN: "TENANT_ADMIN",
  ADMINISTRATOR: "ADMINISTRATOR",
  CONTENT_MANAGER: "CONTENT_MANAGER",
  TEACHER: "TEACHER",
  STUDENT: "STUDENT",
  PARENT: "PARENT",
} as const;

export type Role = (typeof Role)[keyof typeof Role];
export type RoleCode = Role;
