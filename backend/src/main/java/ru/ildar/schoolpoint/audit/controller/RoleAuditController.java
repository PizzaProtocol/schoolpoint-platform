package ru.ildar.schoolpoint.audit.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import ru.ildar.schoolpoint.audit.dto.AuditEventResponse;
import ru.ildar.schoolpoint.audit.dto.AuditSearchRequest;
import ru.ildar.schoolpoint.audit.service.RoleAuditQueryService;

@Tag(name = "Role Audit")
@RestController
@RequestMapping("/api/v1/system/roles")
@RequiredArgsConstructor
public class RoleAuditController {

    private final RoleAuditQueryService roleAuditQueryService;

    @Operation(summary = "Get audit events for a specific role",
               description = "Returns paginated audit events where targetType=Role and targetName matches the role code.")
    @GetMapping("/{roleCode}/audit")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).AUDIT_VIEW)")
    public ResponseEntity<Page<AuditEventResponse>> getRoleAudit(
            @PathVariable String roleCode,
            @Parameter(description = "Sort by: id, eventId, occurredAt, eventType, category, result, actorId")
            @PageableDefault(size = 20, sort = "occurredAt", direction = Sort.Direction.DESC) Pageable pageable) {

        AuditSearchRequest request = new AuditSearchRequest(
                null, null, null, null, null, null, null,
                roleCode,
                null, null, null, null, null, null, null);

        return ResponseEntity.ok(roleAuditQueryService.findEvents(request, pageable));
    }
}
