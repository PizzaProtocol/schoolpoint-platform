package ru.ildar.schoolpoint.media.controller.admin;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.ResponseEntity;
import ru.ildar.schoolpoint.media.application.service.MediaStorage;
import ru.ildar.schoolpoint.media.domain.model.AssetType;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;
import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetRepository;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AdminStorageInventoryControllerTest {

    @Mock
    private MediaStorage mediaStorage;

    @Mock
    private MediaAssetRepository mediaAssetRepository;

    @Test
    @DisplayName("inventory enriches physical keys with DB metadata: size, mimeType, status, shard")
    void inventoryMapsDbMetadataToResult() {
        String key = UUID.randomUUID().toString();
        MediaAsset asset = mock(MediaAsset.class);
        when(asset.getStorageKey()).thenReturn(key);
        when(asset.getId()).thenReturn(99L);
        when(asset.getOriginalName()).thenReturn("report.pdf");
        when(asset.getMimeType()).thenReturn("application/pdf");
        when(asset.getSizeBytes()).thenReturn(1024L);
        when(asset.getAssetType()).thenReturn(AssetType.FILE);
        when(asset.isDeleted()).thenReturn(false);
        when(asset.getOrphanedAt()).thenReturn(null);
        when(mediaAssetRepository.findByStorageKeyIn(List.of(key)))
                .thenReturn(List.of(asset));
        when(mediaAssetRepository.countReferences(99L)).thenReturn(0);

        Map<String, Instant> storedKeys = Map.of(key, Instant.parse("2026-01-01T00:00:00Z"));
        when(mediaStorage.inventory())
                .thenReturn(new MediaStorage.StorageInventory(storedKeys, List.of()));
        when(mediaStorage.getPhysicalSize(key)).thenReturn(1024L);
        when(mediaAssetRepository.findAllStorageKeys()).thenReturn(List.of(key));
        when(mediaAssetRepository.countReferences(99L)).thenReturn(0);

        ResponseEntity<List<Map<String, Object>>> response = controller().inventory();

        assertThat(response.getStatusCode().is2xxSuccessful()).isTrue();
        assertThat(response.getBody()).hasSize(1);

        Map<String, Object> item = response.getBody().get(0);
        assertThat(item.get("storageKey")).isEqualTo(key);
        assertThat(item.get("sizeBytes")).isEqualTo(1024L);
        assertThat(item.get("physicalSizeBytes")).isEqualTo(1024L);
        assertThat(item.get("sizeMismatch")).isEqualTo(false);
        assertThat(item.get("originalName")).isEqualTo("report.pdf");
        assertThat(item.get("mimeType")).isEqualTo("application/pdf");
        assertThat(item.get("assetType")).isEqualTo("FILE");
        assertThat(item.get("status")).isEqualTo("ACTIVE");
        assertThat(item.get("assetId")).isEqualTo(99L);
        assertThat(item.get("existsInDb")).isEqualTo(true);
        assertThat(item.get("shard")).isEqualTo(key.substring(0, 2));
    }

    @Test
    @DisplayName("inventory: size not zeroed by minor I/O error; physicalSizeBytes=null, logs error")
    void inventoryDoesNotZeroSizeOnIoError() {
        String key = UUID.randomUUID().toString();
        Map<String, Instant> storedKeys = Map.of(key, Instant.now());

        when(mediaStorage.inventory())
                .thenReturn(new MediaStorage.StorageInventory(storedKeys, List.of()));
        when(mediaStorage.getPhysicalSize(key)).thenReturn(-1L); // I/O error marker
        when(mediaAssetRepository.findAllStorageKeys()).thenReturn(List.of());

        ResponseEntity<List<Map<String, Object>>> response = controller().inventory();

        Map<String, Object> item = response.getBody().get(0);
        assertThat(item.get("sizeBytes")).isNull();      // нет DB-записи → null
        assertThat(item.get("physicalSizeBytes")).isNull(); // -1 → null
    }

    @Test
    @DisplayName("inventory: null DB record but physical size available (no I/O error)")
    void inventoryUsesPhysicalSizeWhenNoDbRecord() {
        String key = UUID.randomUUID().toString();
        Map<String, Instant> storedKeys = Map.of(key, Instant.now());

        when(mediaStorage.inventory())
                .thenReturn(new MediaStorage.StorageInventory(storedKeys, List.of()));
        when(mediaStorage.getPhysicalSize(key)).thenReturn(512L);
        when(mediaAssetRepository.findAllStorageKeys()).thenReturn(List.of());

        ResponseEntity<List<Map<String, Object>>> response = controller().inventory();

        Map<String, Object> item = response.getBody().get(0);
        assertThat(item.get("sizeBytes")).isEqualTo(512L); // fallback to physical when DB unavailable
        assertThat(item.get("physicalSizeBytes")).isEqualTo(512L);
        assertThat(item.get("status")).isEqualTo("UNKNOWN");
    }

    @Test
    @DisplayName("inventory: DB repository exception handled gracefully")
    void inventoryHandlesDbFailureGracefully() {
        String key = UUID.randomUUID().toString();
        Map<String, Instant> storedKeys = Map.of(key, Instant.now());
        when(mediaStorage.inventory())
                .thenReturn(new MediaStorage.StorageInventory(storedKeys, List.of()));
        when(mediaStorage.getPhysicalSize(key)).thenReturn(512L);
        when(mediaAssetRepository.findAllStorageKeys()).thenThrow(new RuntimeException("db down"));

        ResponseEntity<List<Map<String, Object>>> response = controller().inventory();

        assertThat(response.getStatusCode().is2xxSuccessful()).isTrue();
        Map<String, Object> item = response.getBody().get(0);
        assertThat(item.get("existsInDb")).isEqualTo(false);
        assertThat(item.get("physicalSizeBytes")).isEqualTo(512L);
        assertThat(item.get("sizeBytes")).isEqualTo(512L); // fallback to physical when DB unavailable
    }

    @Test
    @DisplayName("inventory: deleted asset maps status DELETED")
    void inventoryDeletedAssetStatus() {
        String key = UUID.randomUUID().toString();
        MediaAsset asset = mock(MediaAsset.class);
        when(asset.getStorageKey()).thenReturn(key);
        when(asset.getId()).thenReturn(7L);
        when(asset.getOriginalName()).thenReturn("img.png");
        when(asset.getMimeType()).thenReturn("image/png");
        when(asset.getSizeBytes()).thenReturn(2048L);
        when(asset.getAssetType()).thenReturn(AssetType.IMAGE);
        when(asset.isDeleted()).thenReturn(true);
        when(mediaAssetRepository.findByStorageKeyIn(List.of(key)))
                .thenReturn(List.of(asset));

        Map<String, Instant> storedKeys = Map.of(key, Instant.now());
        when(mediaStorage.inventory()).thenReturn(new MediaStorage.StorageInventory(storedKeys, List.of()));
        when(mediaStorage.getPhysicalSize(key)).thenReturn(2048L);
        when(mediaAssetRepository.findAllStorageKeys()).thenReturn(List.of(key));
        when(mediaAssetRepository.countReferences(7L)).thenReturn(0);

        ResponseEntity<List<Map<String, Object>>> response = controller().inventory();

        Map<String, Object> item = response.getBody().get(0);
        assertThat(item.get("status")).isEqualTo("DELETED");
        assertThat(item.get("sizeBytes")).isEqualTo(2048L);
        assertThat(item.get("isDeleted")).isEqualTo(true);
    }

    private AdminStorageInventoryController controller() {
        return new AdminStorageInventoryController(mediaStorage, mediaAssetRepository);
    }
}
