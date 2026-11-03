package ru.ildar.schoolpoint.media.controller.admin;

import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.media.application.service.MediaStorage;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;
import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetRepository;

import java.time.Instant;
import java.util.*;

@RestController
@RequestMapping("/api/admin/media/storage")
@RequiredArgsConstructor
public class AdminStorageInventoryController {

    private final MediaStorage mediaStorage;
    private final MediaAssetRepository mediaAssetRepository;

    @GetMapping("/inventory")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).MEDIA_ASSET_VIEW)")
    public ResponseEntity<List<Map<String, Object>>> inventory() {
        MediaStorage.StorageInventory inv = mediaStorage.inventory();
        Map<String, MediaAsset> dbByKey = new HashMap<>();
        try {
            List<String> keys = mediaAssetRepository.findAllStorageKeys();
            if (keys != null && !keys.isEmpty()) {
                List<MediaAsset> assets = mediaAssetRepository.findByStorageKeyIn(keys);
                for (MediaAsset asset : assets) {
                    if (asset.getStorageKey() != null) {
                        dbByKey.put(asset.getStorageKey(), asset);
                    }
                }
            }
        } catch (Exception e) {
            // graceful: proceed with empty DB map
        }

        List<Map<String, Object>> result = new ArrayList<>();
        for (Map.Entry<String, Instant> entry : inv.storedKeys().entrySet()) {
            String key = entry.getKey();
            MediaAsset asset = dbByKey.get(key);
            long physicalSize = mediaStorage.getPhysicalSize(key);

            Map<String, Object> item = new HashMap<>();
            item.put("storageKey", key);
            item.put("lastModified", entry.getValue() != null ? entry.getValue().toString() : null);
            item.put("existsInDb", asset != null);
            item.put("hasActiveReferences", asset != null
                    ? mediaAssetRepository.countReferences(asset.getId()) > 0
                    : Boolean.FALSE);
            item.put("isDeleted", asset != null && asset.isDeleted());
            item.put("sizeBytes", asset != null ? asset.getSizeBytes() : physicalSize >= 0 ? physicalSize : null);
            item.put("originalName", asset != null ? asset.getOriginalName() : null);
            item.put("assetType", asset != null ? asset.getAssetType().name() : null);
            item.put("status", asset != null
                    ? (asset.isDeleted() ? "DELETED"
                            : asset.getOrphanedAt() != null ? "PENDING_DELETE"
                            : "ACTIVE")
                    : "UNKNOWN");
            item.put("assetId", asset != null ? asset.getId() : null);
            item.put("shard", shardOf(key));
            item.put("mimeType", asset != null ? asset.getMimeType() : null);
            item.put("physicalSizeBytes", physicalSize >= 0 ? physicalSize : null);
            item.put("sizeMismatch", asset != null && physicalSize >= 0
                    && !Objects.equals(asset.getSizeBytes(), physicalSize));
            result.add(item);
        }
        return ResponseEntity.ok(result);
    }

    private static String shardOf(String key) {
        if (key == null || key.length() < 2) return "—";
        return key.substring(0, 2);
    }
}
