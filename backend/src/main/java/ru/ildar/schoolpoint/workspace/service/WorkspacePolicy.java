package ru.ildar.schoolpoint.workspace.service;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.workspace.model.Workspace;

import java.util.Collection;
import java.util.EnumSet;

@Component
public class WorkspacePolicy {

    public EnumSet<Workspace> resolve(Collection<RoleCode> roles) {
        if (roles == null || roles.isEmpty()) {
            return EnumSet.noneOf(Workspace.class);
        }

        EnumSet<Workspace> workspaces = EnumSet.noneOf(Workspace.class);
        for (RoleCode role : roles) {
            workspaces.add(mapRoleToWorkspace(role));
        }
        return workspaces;
    }

    private static Workspace mapRoleToWorkspace(RoleCode role) {
        return switch (role) {
            case SYSTEM_ADMIN -> Workspace.SYSTEM;
            case ADMINISTRATOR -> Workspace.ADMIN;
            case CONTENT_MANAGER -> Workspace.CONTENT;
            case TEACHER -> Workspace.TEACHER;
            case STUDENT -> Workspace.STUDENT;
            case PARENT -> Workspace.PARENT;
        };
    }
}
