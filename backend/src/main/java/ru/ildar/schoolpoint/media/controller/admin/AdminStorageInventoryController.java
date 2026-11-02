package ru.ildar.schoolpoint.media.controller.admin;

import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.media.application.service.MediaStorage;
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
        Set<String> dbKeys = new HashSet<>();
        try {
            List<String> keys = mediaAssetRepository.findAllStorageKeys();
            if (keys != null) dbKeys.addAll(keys);
        } catch (Exception e) {
            // graceful: proceed with empty DB set
        }
        List<Map<String, Object>> result = new ArrayList<>();
        for (Map.Entry<String, Instant> entry : inv.storedKeys().entrySet()) {
            Map<String, Object> item = new HashMap<>();
            item.put("storageKey", entry.getKey());
            item.put("lastModified", entry.getValue() != null ? entry.getValue().toString() : null);
            item.put("existsInDb", dbKeys.contains(entry.getKey()));
            item.put("hasActiveReferences", Boolean.FALSE);
            item.put("isDeleted", Boolean.FALSE);
            item.put("sizeBytes", 0);
            item.put("originalName", null);
            item.put("assetType", null);
            item.put("status", null);
            item.put("assetId", null);
            item.put("shard", shardOf(entry.getKey()));
            result.add(item);
        }
        return ResponseEntity.ok(result);
    }

    private static String shardOf(String key) {
        if (key == null || key.length() < 2) return "—";
        return key.substring(0, 2);
    }
}
