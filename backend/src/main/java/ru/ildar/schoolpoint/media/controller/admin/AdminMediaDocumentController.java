package ru.ildar.schoolpoint.media.controller.admin;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.education.application.dto.admin.AdminDocumentDetailDto;
import ru.ildar.schoolpoint.education.application.dto.admin.AdminDocumentListItemDto;
import ru.ildar.schoolpoint.education.application.dto.admin.DocumentState;
import ru.ildar.schoolpoint.education.application.dto.admin.DocumentStateChangeRequest;
import ru.ildar.schoolpoint.media.application.dto.BulkSoftDeleteRequest;
import ru.ildar.schoolpoint.education.application.dto.admin.DocumentStateChangeRequest;
import ru.ildar.schoolpoint.education.application.dto.admin.DocumentType;
import ru.ildar.schoolpoint.media.application.service.AdminMediaDocumentManagementService;

import java.util.UUID;

@RestController
@RequestMapping("/api/admin/media/documents")
@RequiredArgsConstructor
@Validated
public class AdminMediaDocumentController {

    private final AdminMediaDocumentManagementService documentManagementService;

    @GetMapping
    @PreAuthorize("hasAnyAuthority('SYSTEM_ADMIN_VIEW', 'MEDIA_ASSET_VIEW')")
    public Page<AdminDocumentListItemDto> searchDocuments(
            @RequestParam(required = false) DocumentType type,
            @RequestParam(required = false) DocumentState state,
            @RequestParam(required = false) Long mediaAssetId,
            @RequestParam(required = false) String fileName,
            @RequestParam(required = false) Long exerciseId,
            @RequestParam(required = false) Boolean hasAttempts,
            @RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
        if (type == null) {
            throw new IllegalArgumentException("Document type is required");
        }
        Pageable pageable = PageRequest.of(page, size,
                Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id")));
        return documentManagementService.searchDocuments(type, state, mediaAssetId,
                fileName, exerciseId, hasAttempts, pageable);
    }

    @GetMapping("/{type}/{id}")
    @PreAuthorize("hasAnyAuthority('SYSTEM_ADMIN_VIEW', 'MEDIA_ASSET_VIEW')")
    public AdminDocumentDetailDto getDocumentDetail(
            @PathVariable DocumentType type,
            @PathVariable UUID id) {
        return documentManagementService.getDocumentDetail(type, id);
    }

    @PostMapping("/{type}/{id}/soft-delete")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).MEDIA_ASSET_MANAGE)")
    public ResponseEntity<Void> softDeleteDocument(
            @PathVariable DocumentType type,
            @PathVariable UUID id,
            @Valid @RequestBody DocumentStateChangeRequest request,
            @AuthenticationPrincipal CurrentUser currentUser) {
        if (currentUser == null || currentUser.userId() == null) {
            throw new ru.ildar.schoolpoint.authorization.exception.AccessDeniedException("Authenticated administrator is required");
        }
        documentManagementService.softDelete(type, id, request, currentUser.userId());
        return ResponseEntity.ok().build();
    }

    @PostMapping("/{type}/{id}/restore")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).MEDIA_ASSET_MANAGE)")
    public ResponseEntity<Void> restoreDocument(
            @PathVariable DocumentType type,
            @PathVariable UUID id,
            @AuthenticationPrincipal CurrentUser currentUser) {
        if (currentUser == null || currentUser.userId() == null) {
            throw new ru.ildar.schoolpoint.authorization.exception.AccessDeniedException("Authenticated administrator is required");
        }
        documentManagementService.restore(type, id, currentUser.userId());
        return ResponseEntity.ok().build();
    }

    @PostMapping("/bulk-soft-delete")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).MEDIA_ASSET_MANAGE)")
    public ResponseEntity<Void> bulkSoftDelete(@RequestBody @Valid BulkSoftDeleteRequest request,
                                               @AuthenticationPrincipal CurrentUser currentUser) {
        if (currentUser == null || currentUser.userId() == null) {
            throw new ru.ildar.schoolpoint.authorization.exception.AccessDeniedException("Authenticated administrator is required");
        }
        documentManagementService.bulkSoftDelete(request.targets(), request.reason(), currentUser.userId());
        return ResponseEntity.ok().build();
    }
}
