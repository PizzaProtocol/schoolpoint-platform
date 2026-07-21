package ru.ildar.schoolpoint.audit.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import ru.ildar.schoolpoint.audit.dto.AuditEventResponse;
import ru.ildar.schoolpoint.audit.dto.AuditSearchRequest;
import ru.ildar.schoolpoint.audit.service.AuditEventChainService;
import ru.ildar.schoolpoint.audit.service.AuditExportService;
import ru.ildar.schoolpoint.audit.service.AuditQueryService;
import ru.ildar.schoolpoint.audit.service.AuditTimelineService;

import java.util.List;
import java.util.UUID;

@Tag(name = "Audit Center")
@RestController
@RequestMapping("/api/v1/admin/audit")
@RequiredArgsConstructor
public class AuditQueryController {

    private final AuditQueryService auditQueryService;
    private final AuditTimelineService auditTimelineService;
    private final AuditEventChainService auditEventChainService;
    private final AuditExportService auditExportService;

    @Operation(summary = "Search audit events",
               description = "Returns paginated audit events filtered by category, event type, result, actor, risk level, date range, or free-text search.")
    @GetMapping("/events")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).AUDIT_VIEW)")
    public ResponseEntity<Page<AuditEventResponse>> searchEvents(
            @Valid @ModelAttribute AuditSearchRequest request,
            @Parameter(description = "Sort by: id, eventId, occurredAt, eventType, category, result, actorId, riskLevel")
            @PageableDefault(size = 20, sort = "occurredAt", direction = Sort.Direction.DESC) Pageable pageable) {

        return ResponseEntity.ok(auditQueryService.findEvents(request, pageable));
    }

    @Operation(summary = "Get entity timeline",
               description = "Returns all audit events for a specific entity in chronological order. " +
                   "Example: /api/v1/admin/audit/timeline/SUBJECT/42 shows the full history of subject #42.")
    @GetMapping("/timeline/{resourceType}/{resourceId}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).AUDIT_VIEW)")
    public ResponseEntity<Page<AuditEventResponse>> getEntityTimeline(
            @PathVariable String resourceType,
            @PathVariable String resourceId,
            @PageableDefault(size = 50, sort = "occurredAt", direction = Sort.Direction.ASC) Pageable pageable) {

        return ResponseEntity.ok(auditTimelineService.getTimeline(resourceType, resourceId, pageable));
    }

    @Operation(summary = "Get event chain by correlation ID",
               description = "Returns all events related by the same correlation ID. " +
                   "Useful for investigating complete user action flows.")
    @GetMapping("/events/{eventId}/chain")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).AUDIT_VIEW)")
    public ResponseEntity<List<AuditEventResponse>> getEventChain(
            @PathVariable UUID eventId) {

        return ResponseEntity.ok(auditEventChainService.getEventChain(eventId));
    }

    @Operation(summary = "Export audit events as CSV",
               description = "Exports filtered audit events in CSV format. Supports all search filters.")
    @GetMapping(value = "/export/csv", produces = "text/csv")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).AUDIT_EXPORT)")
    public ResponseEntity<byte[]> exportCsv(@Valid @ModelAttribute AuditSearchRequest request) {
        byte[] csv = auditExportService.exportCsv(request);
        return ResponseEntity.ok()
            .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=audit_export.csv")
            .contentType(MediaType.parseMediaType("text/csv"))
            .body(csv);
    }

    @Operation(summary = "Export audit events as JSON",
               description = "Exports filtered audit events in JSON format. Supports all search filters.")
    @GetMapping(value = "/export/json", produces = MediaType.APPLICATION_JSON_VALUE)
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).AUDIT_EXPORT)")
    public ResponseEntity<byte[]> exportJson(@Valid @ModelAttribute AuditSearchRequest request) {
        byte[] json = auditExportService.exportJson(request);
        return ResponseEntity.ok()
            .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=audit_export.json")
            .contentType(MediaType.APPLICATION_JSON)
            .body(json);
    }
}
