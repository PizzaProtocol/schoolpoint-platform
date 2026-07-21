package ru.ildar.schoolpoint.delegation.controller;

import jakarta.validation.constraints.NotNull;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.delegation.dto.DelegationRuleResponse;
import ru.ildar.schoolpoint.delegation.service.DelegationRuleService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/delegation/rules")
public class DelegationRuleController {

    private final DelegationRuleService ruleService;

    public DelegationRuleController(DelegationRuleService ruleService) {
        this.ruleService = ruleService;
    }

    @GetMapping
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PERMISSION_GRANT)")
    public ResponseEntity<List<DelegationRuleResponse>> getRules() {
        return ResponseEntity.ok(ruleService.getRules());
    }

    @PostMapping
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PERMISSION_GRANT)")
    public ResponseEntity<Void> addRule(
            @RequestParam @NotNull RoleCode roleCode,
            @RequestParam @NotNull Long permissionId,
            @AuthenticationPrincipal CurrentUser currentUser) {
        ruleService.addRule(roleCode, permissionId, currentUser.userId());
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/{ruleId}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PERMISSION_GRANT)")
    public ResponseEntity<Void> removeRule(
            @PathVariable Long ruleId,
            @AuthenticationPrincipal CurrentUser currentUser) {
        ruleService.removeRule(ruleId, currentUser.userId());
        return ResponseEntity.noContent().build();
    }
}
