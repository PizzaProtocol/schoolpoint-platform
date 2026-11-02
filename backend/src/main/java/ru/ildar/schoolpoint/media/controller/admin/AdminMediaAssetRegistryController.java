package ru.ildar.schoolpoint.media.controller.admin;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.common.util.SearchPatternUtil;
import ru.ildar.schoolpoint.media.application.dto.AdminMediaAssetRegistryItem;
import ru.ildar.schoolpoint.media.application.dto.BulkDeleteRequestDto;
import ru.ildar.schoolpoint.media.application.dto.DeleteRequestDto;
import ru.ildar.schoolpoint.media.application.service.AdminMediaAssetHardDeleteService;
import ru.ildar.schoolpoint.media.application.service.AdminMediaAssetRegistryService;
import ru.ildar.schoolpoint.media.domain.model.AssetType;

@RestController
@RequestMapping("/api/admin/media/assets")
@RequiredArgsConstructor
public class AdminMediaAssetRegistryController {

    private final AdminMediaAssetRegistryService adminMediaAssetRegistryService;
    private final AdminMediaAssetHardDeleteService adminMediaAssetHardDeleteService;

    @GetMapping("/registry")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).MEDIA_ASSET_VIEW)")
    public ResponseEntity<Page<AdminMediaAssetRegistryItem>> registry(
            @RequestParam(required = false) String assetType,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {

        String pattern = SearchPatternUtil.normalizeSearchPattern(search);
        if (pattern == null) {
            pattern = "";
        }

        AssetType type = (assetType == null || assetType.isBlank())
                ? AssetType.AUDIO
                : AssetType.valueOf(assetType);

        PageRequest pageable = PageRequest.of(
                page,
                size,
                Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id"))
        );

        Page<AdminMediaAssetRegistryItem> result =
                adminMediaAssetRegistryService.getRegistry(type, pattern, pageable);

        return ResponseEntity.ok(result);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).MEDIA_ASSET_DELETE)")
    public ResponseEntity<java.util.Map<String, Object>> deleteSingle(
            @PathVariable Long id,
            @RequestBody @Valid DeleteRequestDto dto,
            @AuthenticationPrincipal CurrentUser currentUser) {
        java.util.Map<String, Object> result = adminMediaAssetHardDeleteService.delete(
                id,
                dto != null ? dto.reason() : null,
                dto != null ? dto.details() : null,
                currentUser
        );
        return ResponseEntity.ok(result);
    }

    @PostMapping("/bulk-delete")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).MEDIA_ASSET_DELETE)")
    public ResponseEntity<java.util.Map<String, Object>> bulkDelete(
            @RequestBody @Valid BulkDeleteRequestDto dto,
            @AuthenticationPrincipal CurrentUser currentUser) {
        java.util.Map<String, Object> result = adminMediaAssetHardDeleteService.bulkDelete(
                dto != null ? dto.getIds() : null,
                dto != null ? dto.getReason() : null,
                dto != null ? dto.getDetails() : null,
                currentUser
        );
        return ResponseEntity.ok(result);
    }
}
