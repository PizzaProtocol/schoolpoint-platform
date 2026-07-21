package ru.ildar.schoolpoint.role.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.role.service.RoleService;
import ru.ildar.schoolpoint.roleassignment.dto.RoleSummaryResponse;

import java.util.List;

@RestController
@RequestMapping("/api/v1/roles")
public class RoleController {

    private final RoleService roleService;

    public RoleController(RoleService roleService) {
        this.roleService = roleService;
    }

    @GetMapping
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).ROLE_VIEW)")
    public ResponseEntity<List<RoleSummaryResponse>> getRoles() {
        return ResponseEntity.ok(roleService.getRoles());
    }
}
