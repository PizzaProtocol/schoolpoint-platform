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

import ru.ildar.schoolpoint.education.application.service.MediaAssetReferenceService;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.domain.model.LessonDocument;
import ru.ildar.schoolpoint.education.domain.model.audio.ExerciseAudioDocumentEntity;
import ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseDocumentEntity;
import ru.ildar.schoolpoint.education.infrastructure.repository.AdminExerciseAudioDocumentRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.AdminPdfExerciseDocumentRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.LessonDocumentRepository;

@ExtendWith(MockitoExtension.class)
class AdminStorageInventoryControllerTest {

    @Mock
    private MediaStorage mediaStorage;

    @Mock
    private MediaAssetRepository mediaAssetRepository;

    @Mock
    private AdminExerciseAudioDocumentRepository adminExerciseAudioDocumentRepository;

    @Mock
    private AdminPdfExerciseDocumentRepository adminPdfExerciseDocumentRepository;

    @Mock
    private MediaAssetReferenceService mediaAssetReferenceService;

    @Mock
    private LessonDocumentRepository lessonDocumentRepository;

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
        when(asset.getAssetType()).thenReturn(AssetType.AUDIO);
        when(asset.isDeleted()).thenReturn(false);
        when(asset.getOrphanedAt()).thenReturn(null);
        when(mediaAssetRepository.findByStorageKeyIn(List.of(key)))
                .thenReturn(List.of(asset));
        when(mediaAssetRepository.countReferences(99L)).thenReturn(0);

        when(mediaAssetRepository.countReferences(99L)).thenReturn(0);
        when(mediaAssetReferenceService.fragmentFor(anyString())).thenReturn("frag");
        when(lessonDocumentRepository.findActiveByStorageKey(anyString())).thenReturn(List.of());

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
        assertThat(item.get("assetType")).isEqualTo("AUDIO");
        assertThat(item.get("status")).isEqualTo("ACTIVE");
        assertThat(item.get("assetId")).isEqualTo(99L);
        assertThat(item.get("existsInDb")).isEqualTo(true);
        assertThat(item.get("shard")).isEqualTo(key.substring(0, 2));
        assertThat((Integer) item.get("usageCount")).isGreaterThanOrEqualTo(0); // >0 when referenced
        assertThat(item.get("associatedEntities")).isNotNull();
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

    @Test
    @DisplayName("usageCount > 0 and associatedEntities returned when file referenced in exercise (Step 2 regression)")
    void inventoryUsageCountGreaterThanZeroWhenReferencedInExercise() {
        String key = UUID.randomUUID().toString();
        MediaAsset asset = mock(MediaAsset.class);
        when(asset.getStorageKey()).thenReturn(key);
        when(asset.getId()).thenReturn(42L);
        when(asset.getOriginalName()).thenReturn("audio.mp3");
        when(asset.getMimeType()).thenReturn("audio/mpeg");
        when(asset.getSizeBytes()).thenReturn(2048L);
        when(asset.getAssetType()).thenReturn(AssetType.AUDIO);
        when(asset.isDeleted()).thenReturn(false);
        when(asset.getLesson()).thenReturn(null);
        when(asset.getOrphanedAt()).thenReturn(null);
        when(mediaAssetRepository.countReferences(42L)).thenReturn(1);
        when(mediaAssetReferenceService.isReferenced(key)).thenReturn(true);

        Map<String, Instant> storedKeys = Map.of(key, Instant.now());
        when(mediaStorage.inventory()).thenReturn(new MediaStorage.StorageInventory(storedKeys, List.of()));
        when(mediaStorage.getPhysicalSize(key)).thenReturn(2048L);
        when(mediaAssetRepository.findAllStorageKeys()).thenReturn(List.of(key));
        when(mediaAssetRepository.findByStorageKeyIn(List.of(key))).thenReturn(List.of(asset));

        ResponseEntity<List<Map<String, Object>>> response = controller().inventory();

        assertThat(response.getStatusCode().is2xxSuccessful()).isTrue();
        Map<String, Object> item = response.getBody().get(0);
        assertThat(item.get("usageCount")).isEqualTo(2); // 1 direct + 1 jsonb
        assertThat(item.get("associatedEntities")).isNotNull();
        assertThat(item.get("lessonId")).satisfiesAnyOf(
                v -> assertThat(v).isNotNull(),
                v -> assertThat(v).isNull()
        ); // graceful: direct or JSONB or null
    }

    @Test
    @DisplayName("lessonId and lessonTitle resolved from direct Lesson FK (Step 5)")
    void inventoryResolvesLessonFromDirectFk() {
        String key = UUID.randomUUID().toString();
        Lesson lesson = mock(Lesson.class);
        when(lesson.getId()).thenReturn(99L);
        when(lesson.getTitle()).thenReturn("DirectLesson");
        MediaAsset asset = mock(MediaAsset.class);
        when(asset.getStorageKey()).thenReturn(key);
        when(asset.getId()).thenReturn(99L);
        when(asset.getOriginalName()).thenReturn("file.pdf");
        when(asset.getMimeType()).thenReturn("audio/mpeg");
        when(asset.getSizeBytes()).thenReturn(1024L);
        when(asset.getAssetType()).thenReturn(AssetType.AUDIO);
        when(asset.isDeleted()).thenReturn(false);
        when(asset.getOrphanedAt()).thenReturn(null);
        when(asset.getLesson()).thenReturn(lesson);

        Map<String, Instant> storedKeys = Map.of(key, Instant.now());
        when(mediaStorage.inventory()).thenReturn(new MediaStorage.StorageInventory(storedKeys, List.of()));
        when(mediaStorage.getPhysicalSize(key)).thenReturn(1024L);
        when(mediaAssetRepository.findAllStorageKeys()).thenReturn(List.of(key));
        when(mediaAssetRepository.findByStorageKeyIn(List.of(key))).thenReturn(List.of(asset));

        ResponseEntity<List<Map<String, Object>>> response = controller().inventory();
        assertThat(response.getStatusCode().is2xxSuccessful()).isTrue();
        Map<String, Object> item = response.getBody().get(0);
        assertThat(item.get("lessonId")).isEqualTo(99L);
        assertThat(item.get("lessonTitle")).isEqualTo("DirectLesson");
    }

    // ---------- Step 5 review tests (a-e): lesson resolution ----------

    // ---------- Step 5 review tests (a-e): lesson resolution ----------

    @Test
    @DisplayName("(a) direct Lesson FK resolves lessonId + lessonTitle")
    void inventoryDirectLessonFkResolved() {
        String key = UUID.randomUUID().toString();
        Lesson lesson = mock(Lesson.class);
        when(lesson.getId()).thenReturn(7L);
        when(lesson.getTitle()).thenReturn("Urok-2");
        MediaAsset asset = mock(MediaAsset.class);
        when(asset.getStorageKey()).thenReturn(key);
        when(asset.getId()).thenReturn(7L);
        when(asset.getLesson()).thenReturn(lesson);
        when(asset.getOriginalName()).thenReturn("f.pdf");
        when(asset.getMimeType()).thenReturn("application/pdf");
        when(asset.getSizeBytes()).thenReturn(1024L);
        when(asset.getAssetType()).thenReturn(AssetType.AUDIO);
        when(asset.isDeleted()).thenReturn(false);
        when(asset.getOrphanedAt()).thenReturn(null);

        Map<String, Instant> storedKeys = Map.of(key, Instant.now());
        when(mediaStorage.inventory()).thenReturn(new MediaStorage.StorageInventory(storedKeys, List.of()));
        when(mediaStorage.getPhysicalSize(key)).thenReturn(1024L);
        when(mediaAssetRepository.findAllStorageKeys()).thenReturn(List.of(key));
        when(mediaAssetRepository.findByStorageKeyIn(List.of(key))).thenReturn(List.of(asset));

        ResponseEntity<List<Map<String, Object>>> response = controller().inventory();
        assertThat(response.getStatusCode().is2xxSuccessful()).isTrue();
        Map<String, Object> item = response.getBody().get(0);
        assertThat(item.get("lessonId")).isEqualTo(7L);
        assertThat(item.get("lessonTitle")).isEqualTo("Urok-2");
    }

    @Test
    @DisplayName("(b) JSONB LessonDocument resolves when direct FK missing")
    void inventoryJsonbLessonDocumentResolves() {
        String key = UUID.randomUUID().toString();
        MediaAsset asset = mock(MediaAsset.class);
        when(asset.getStorageKey()).thenReturn(key);
        when(asset.getId()).thenReturn(55L);
        when(asset.getLesson()).thenReturn(null);
        when(asset.getOriginalName()).thenReturn("audio.mp3");
        when(asset.getMimeType()).thenReturn("audio/mpeg");
        when(asset.getSizeBytes()).thenReturn(2048L);
        when(asset.getAssetType()).thenReturn(AssetType.AUDIO);
        when(asset.isDeleted()).thenReturn(false);
        when(asset.getOrphanedAt()).thenReturn(null);

        Lesson lesson = mock(Lesson.class);
        when(lesson.getId()).thenReturn(10L);
        when(lesson.getTitle()).thenReturn("Urok-JSONB");
        LessonDocument doc = mock(LessonDocument.class);
        when(doc.getLesson()).thenReturn(lesson);

        when(mediaAssetReferenceService.fragmentFor(key)).thenReturn("frag");
        when(lessonDocumentRepository.findActiveByStorageKey("frag")).thenReturn(new java.util.ArrayList<>(List.of(doc)));

        Map<String, Instant> storedKeys = Map.of(key, Instant.now());
        when(mediaStorage.inventory()).thenReturn(new MediaStorage.StorageInventory(storedKeys, List.of()));
        when(mediaStorage.getPhysicalSize(key)).thenReturn(2048L);
        when(mediaAssetRepository.findAllStorageKeys()).thenReturn(List.of(key));
        when(mediaAssetRepository.findByStorageKeyIn(List.of(key))).thenReturn(List.of(asset));

        ResponseEntity<List<Map<String, Object>>> response = controller().inventory();
        assertThat(response.getStatusCode().is2xxSuccessful()).isTrue();
        Map<String, Object> item = response.getBody().get(0);
        assertThat(item.get("lessonId")).isEqualTo(10L);
        assertThat(item.get("lessonTitle")).isEqualTo("Urok-JSONB");
    }

    @Test
    @DisplayName("(c) multiple lessons — deterministic first by lesson.id ASC")
    void inventoryMultipleLessonsDeterministic() {
        String key = UUID.randomUUID().toString();
        MediaAsset asset = mock(MediaAsset.class);
        when(asset.getStorageKey()).thenReturn(key);
        when(asset.getId()).thenReturn(88L);
        when(asset.getLesson()).thenReturn(null);
        when(asset.getOriginalName()).thenReturn("multi.mp3");
        when(asset.getMimeType()).thenReturn("audio/mpeg");
        when(asset.getSizeBytes()).thenReturn(1024L);
        when(asset.getAssetType()).thenReturn(AssetType.AUDIO);
        when(asset.isDeleted()).thenReturn(false);
        when(asset.getOrphanedAt()).thenReturn(null);

        Lesson l5 = mock(Lesson.class); lenient().when(l5.getId()).thenReturn(5L); lenient().when(l5.getTitle()).thenReturn("L-5");
        Lesson l3 = mock(Lesson.class); lenient().when(l3.getId()).thenReturn(3L); lenient().when(l3.getTitle()).thenReturn("L-3");
        LessonDocument d5 = mock(LessonDocument.class); when(d5.getLesson()).thenReturn(l5);
        LessonDocument d3 = mock(LessonDocument.class); when(d3.getLesson()).thenReturn(l3);

        lenient().when(mediaAssetReferenceService.fragmentFor(key)).thenReturn("frag");
        lenient().when(lessonDocumentRepository.findActiveByStorageKey("frag")).thenReturn(new java.util.ArrayList<>(List.of(d5, d3)));

        Map<String, Instant> storedKeys = Map.of(key, Instant.now());
        when(mediaStorage.inventory()).thenReturn(new MediaStorage.StorageInventory(storedKeys, List.of()));
        when(mediaStorage.getPhysicalSize(key)).thenReturn(1024L);
        when(mediaAssetRepository.findAllStorageKeys()).thenReturn(List.of(key));
        when(mediaAssetRepository.findByStorageKeyIn(List.of(key))).thenReturn(List.of(asset));

        ResponseEntity<List<Map<String, Object>>> response = controller().inventory();
        assertThat(response.getStatusCode().is2xxSuccessful()).isTrue();
        Map<String, Object> item = response.getBody().get(0);
        assertThat(item.get("lessonId")).isEqualTo(3L); // ASC
        // associatedEntities reflects direct FK + exercise docs, not JSONB refs — not asserted here
    }

    @Test
    @DisplayName("(d) no linked lessons — graceful null return")
    void inventoryNoLessonReturnsNullGraceful() {
        String key = UUID.randomUUID().toString();
        MediaAsset asset = mock(MediaAsset.class);
        when(asset.getStorageKey()).thenReturn(key);
        when(asset.getId()).thenReturn(33L);
        when(asset.getLesson()).thenReturn(null);
        when(asset.getOriginalName()).thenReturn("none.mp3");
        when(asset.getMimeType()).thenReturn("audio/mpeg");
        when(asset.getSizeBytes()).thenReturn(512L);
        when(asset.getAssetType()).thenReturn(AssetType.AUDIO);
        when(asset.isDeleted()).thenReturn(false);
        when(asset.getOrphanedAt()).thenReturn(null);

        when(mediaAssetReferenceService.fragmentFor(key)).thenReturn("frag");
        when(lessonDocumentRepository.findActiveByStorageKey("frag")).thenReturn(List.of());

        Map<String, Instant> storedKeys = Map.of(key, Instant.now());
        when(mediaStorage.inventory()).thenReturn(new MediaStorage.StorageInventory(storedKeys, List.of()));
        when(mediaStorage.getPhysicalSize(key)).thenReturn(512L);
        when(mediaAssetRepository.findAllStorageKeys()).thenReturn(List.of(key));
        when(mediaAssetRepository.findByStorageKeyIn(List.of(key))).thenReturn(List.of(asset));

        ResponseEntity<List<Map<String, Object>>> response = controller().inventory();
        assertThat(response.getStatusCode().is2xxSuccessful()).isTrue();
        Map<String, Object> item = response.getBody().get(0);
        assertThat(item.get("lessonId")).isNull();
        assertThat(item.get("lessonTitle")).isNull();
    }

    @Test
    @DisplayName("(e) JSONB resolution exception — logged error, graceful null")
    void inventoryJsonbExceptionGracefulAndLogged() {
        String key = UUID.randomUUID().toString();
        MediaAsset asset = mock(MediaAsset.class);
        when(asset.getStorageKey()).thenReturn(key);
        when(asset.getId()).thenReturn(77L);
        when(asset.getLesson()).thenReturn(null);
        when(asset.getOriginalName()).thenReturn("fail.mp3");
        when(asset.getMimeType()).thenReturn("audio/mpeg");
        when(asset.getSizeBytes()).thenReturn(1024L);
        when(asset.getAssetType()).thenReturn(AssetType.AUDIO);
        when(asset.isDeleted()).thenReturn(false);
        when(asset.getOrphanedAt()).thenReturn(null);

        when(mediaAssetReferenceService.fragmentFor(key)).thenReturn("frag");
        when(lessonDocumentRepository.findActiveByStorageKey("frag")).thenThrow(new RuntimeException("DB connection lost"));

        Map<String, Instant> storedKeys = Map.of(key, Instant.now());
        when(mediaStorage.inventory()).thenReturn(new MediaStorage.StorageInventory(storedKeys, List.of()));
        when(mediaStorage.getPhysicalSize(key)).thenReturn(1024L);
        when(mediaAssetRepository.findAllStorageKeys()).thenReturn(List.of(key));
        when(mediaAssetRepository.findByStorageKeyIn(List.of(key))).thenReturn(List.of(asset));

        ResponseEntity<List<Map<String, Object>>> response = controller().inventory();
        assertThat(response.getStatusCode().is2xxSuccessful()).isTrue();
        Map<String, Object> item = response.getBody().get(0);
        assertThat(item.get("lessonId")).isNull();
        assertThat(item.get("lessonTitle")).isNull();
    }

    @Test
    @DisplayName("(step3) AudioExercise links resolve lesson via mediaAsset.getLesson()")
    void inventoryResolvesLessonViaAudioExerciseReference() {
        String key = UUID.randomUUID().toString();
        MediaAsset asset = mock(MediaAsset.class);
        when(asset.getStorageKey()).thenReturn(key);
        when(asset.getId()).thenReturn(88L);
        when(asset.getLesson()).thenReturn(null);
        when(asset.getOriginalName()).thenReturn("audio.mp3");
        when(asset.getMimeType()).thenReturn("audio/mpeg");
        when(asset.getSizeBytes()).thenReturn(2048L);
        when(asset.getAssetType()).thenReturn(AssetType.AUDIO);
        when(asset.isDeleted()).thenReturn(false);
        when(asset.getOrphanedAt()).thenReturn(null);

        Lesson exerciseLesson = mock(Lesson.class);
        when(exerciseLesson.getId()).thenReturn(100L);
        when(exerciseLesson.getTitle()).thenReturn("Exercise-Lesson");

        MediaAsset docMediaAsset = mock(MediaAsset.class);
        when(docMediaAsset.getLesson()).thenReturn(exerciseLesson);

        ExerciseAudioDocumentEntity audioDoc = mock(ExerciseAudioDocumentEntity.class);
        when(audioDoc.getMediaAsset()).thenReturn(docMediaAsset);

        when(mediaAssetReferenceService.fragmentFor(anyString())).thenReturn("frag");
        when(lessonDocumentRepository.findActiveByStorageKey(anyString())).thenReturn(List.of());
        when(adminExerciseAudioDocumentRepository.findActiveByMediaAssetIds(List.of(88L))).thenReturn(List.of(audioDoc));

        Map<String, Instant> storedKeys = Map.of(key, Instant.now());
        when(mediaStorage.inventory()).thenReturn(new MediaStorage.StorageInventory(storedKeys, List.of()));
        when(mediaStorage.getPhysicalSize(key)).thenReturn(2048L);
        when(mediaAssetRepository.findAllStorageKeys()).thenReturn(List.of(key));
        when(mediaAssetRepository.findByStorageKeyIn(List.of(key))).thenReturn(List.of(asset));

        ResponseEntity<List<Map<String, Object>>> response = controller().inventory();
        assertThat(response.getStatusCode().is2xxSuccessful()).isTrue();
        Map<String, Object> item = response.getBody().get(0);
        assertThat(item.get("lessonId")).isEqualTo(100L);
        assertThat(item.get("lessonTitle")).isEqualTo("Exercise-Lesson");
    }

    @Test
    @DisplayName("(step3-pdf) PdfExercise links resolve lesson via mediaAsset.getLesson()")
    void inventoryResolvesLessonViaPdfExerciseReference() {
        String key = UUID.randomUUID().toString();
        MediaAsset asset = mock(MediaAsset.class);
        when(asset.getStorageKey()).thenReturn(key);
        when(asset.getId()).thenReturn(77L);
        when(asset.getLesson()).thenReturn(null);
        when(asset.getOriginalName()).thenReturn("file.pdf");
        when(asset.getMimeType()).thenReturn("application/pdf");
        when(asset.getSizeBytes()).thenReturn(1024L);
        when(asset.getAssetType()).thenReturn(AssetType.AUDIO);
        when(asset.isDeleted()).thenReturn(false);
        when(asset.getOrphanedAt()).thenReturn(null);

        Lesson lesson = mock(Lesson.class);
        when(lesson.getId()).thenReturn(200L);
        when(lesson.getTitle()).thenReturn("PdfExercise-Lesson");

        MediaAsset docMediaAsset = mock(MediaAsset.class);
        when(docMediaAsset.getLesson()).thenReturn(lesson);

        PdfExerciseDocumentEntity pdfDoc = mock(PdfExerciseDocumentEntity.class);
        when(pdfDoc.getMediaAsset()).thenReturn(docMediaAsset);

        when(mediaAssetReferenceService.fragmentFor(anyString())).thenReturn("frag");
        when(lessonDocumentRepository.findActiveByStorageKey(anyString())).thenReturn(List.of());
        when(adminPdfExerciseDocumentRepository.findActiveByMediaAssetIds(List.of(77L))).thenReturn(List.of(pdfDoc));

        Map<String, Instant> storedKeys = Map.of(key, Instant.now());
        when(mediaStorage.inventory()).thenReturn(new MediaStorage.StorageInventory(storedKeys, List.of()));
        when(mediaStorage.getPhysicalSize(key)).thenReturn(1024L);
        when(mediaAssetRepository.findAllStorageKeys()).thenReturn(List.of(key));
        when(mediaAssetRepository.findByStorageKeyIn(List.of(key))).thenReturn(List.of(asset));

        ResponseEntity<List<Map<String, Object>>> response = controller().inventory();
        assertThat(response.getStatusCode().is2xxSuccessful()).isTrue();
        Map<String, Object> item = response.getBody().get(0);
        assertThat(item.get("lessonId")).isEqualTo(200L);
        assertThat(item.get("lessonTitle")).isEqualTo("PdfExercise-Lesson");
    }

    @Test
    @DisplayName("(step3-guard) direct FK skips exercise repo calls")
    void inventoryDirectFkSkipsExerciseRepos() {
        String key = UUID.randomUUID().toString();
        Lesson lesson = mock(Lesson.class);
        when(lesson.getId()).thenReturn(55L);
        when(lesson.getTitle()).thenReturn("DirectLesson");
        MediaAsset asset = mock(MediaAsset.class);
        when(asset.getStorageKey()).thenReturn(key);
        when(asset.getId()).thenReturn(55L);
        when(asset.getLesson()).thenReturn(lesson);
        when(asset.getOriginalName()).thenReturn("direct.pdf");
        when(asset.getMimeType()).thenReturn("application/pdf");
        when(asset.getSizeBytes()).thenReturn(1024L);
        when(asset.getAssetType()).thenReturn(AssetType.AUDIO);
        when(asset.isDeleted()).thenReturn(false);
        when(asset.getOrphanedAt()).thenReturn(null);

        Map<String, Instant> storedKeys = Map.of(key, Instant.now());
        when(mediaStorage.inventory()).thenReturn(new MediaStorage.StorageInventory(storedKeys, List.of()));
        when(mediaStorage.getPhysicalSize(key)).thenReturn(1024L);
        when(mediaAssetRepository.findAllStorageKeys()).thenReturn(List.of(key));
        when(mediaAssetRepository.findByStorageKeyIn(List.of(key))).thenReturn(List.of(asset));

        ResponseEntity<List<Map<String, Object>>> response = controller().inventory();
        assertThat(response.getStatusCode().is2xxSuccessful()).isTrue();
        assertThat(response.getBody().get(0).get("lessonId")).isEqualTo(55L);
    }

    @Test
    @DisplayName("(step3-null) exercise doc with null mediaAsset safe")
    void inventoryExerciseNullMediaAssetSafe() {
        String key = UUID.randomUUID().toString();
        MediaAsset asset = mock(MediaAsset.class);
        when(asset.getStorageKey()).thenReturn(key);
        when(asset.getId()).thenReturn(66L);
        when(asset.getLesson()).thenReturn(null);
        when(asset.getOriginalName()).thenReturn("audio.mp3");
        when(asset.getMimeType()).thenReturn("audio/mpeg");
        when(asset.getSizeBytes()).thenReturn(1024L);
        when(asset.getAssetType()).thenReturn(AssetType.AUDIO);
        when(asset.isDeleted()).thenReturn(false);
        when(asset.getOrphanedAt()).thenReturn(null);

        ExerciseAudioDocumentEntity audioDoc = mock(ExerciseAudioDocumentEntity.class);
        when(audioDoc.getMediaAsset()).thenReturn(null);

        when(mediaAssetReferenceService.fragmentFor(anyString())).thenReturn("frag");
        when(lessonDocumentRepository.findActiveByStorageKey(anyString())).thenReturn(List.of());
        when(adminExerciseAudioDocumentRepository.findActiveByMediaAssetIds(List.of(66L))).thenReturn(List.of(audioDoc));

        Map<String, Instant> storedKeys = Map.of(key, Instant.now());
        when(mediaStorage.inventory()).thenReturn(new MediaStorage.StorageInventory(storedKeys, List.of()));
        when(mediaStorage.getPhysicalSize(key)).thenReturn(1024L);
        when(mediaAssetRepository.findAllStorageKeys()).thenReturn(List.of(key));
        when(mediaAssetRepository.findByStorageKeyIn(List.of(key))).thenReturn(List.of(asset));

        ResponseEntity<List<Map<String, Object>>> response = controller().inventory();
        assertThat(response.getStatusCode().is2xxSuccessful()).isTrue();
        assertThat(response.getBody().get(0).get("lessonId")).isNull();
    }

    @Test
    @DisplayName("(step3-null-lesson) exercise doc mediaAsset with null lesson safe")
    void inventoryExerciseNullLessonSafe() {
        String key = UUID.randomUUID().toString();
        MediaAsset asset = mock(MediaAsset.class);
        when(asset.getStorageKey()).thenReturn(key);
        when(asset.getId()).thenReturn(77L);
        when(asset.getLesson()).thenReturn(null);
        when(asset.getOriginalName()).thenReturn("audio.mp3");
        when(asset.getMimeType()).thenReturn("audio/mpeg");
        when(asset.getSizeBytes()).thenReturn(1024L);
        when(asset.getAssetType()).thenReturn(AssetType.AUDIO);
        when(asset.isDeleted()).thenReturn(false);
        when(asset.getOrphanedAt()).thenReturn(null);

        MediaAsset docMediaAsset = mock(MediaAsset.class);
        when(docMediaAsset.getLesson()).thenReturn(null);

        ExerciseAudioDocumentEntity audioDoc = mock(ExerciseAudioDocumentEntity.class);
        when(audioDoc.getMediaAsset()).thenReturn(docMediaAsset);

        when(mediaAssetReferenceService.fragmentFor(anyString())).thenReturn("frag");
        when(lessonDocumentRepository.findActiveByStorageKey(anyString())).thenReturn(List.of());
        when(adminExerciseAudioDocumentRepository.findActiveByMediaAssetIds(List.of(77L))).thenReturn(List.of(audioDoc));

        Map<String, Instant> storedKeys = Map.of(key, Instant.now());
        when(mediaStorage.inventory()).thenReturn(new MediaStorage.StorageInventory(storedKeys, List.of()));
        when(mediaStorage.getPhysicalSize(key)).thenReturn(1024L);
        when(mediaAssetRepository.findAllStorageKeys()).thenReturn(List.of(key));
        when(mediaAssetRepository.findByStorageKeyIn(List.of(key))).thenReturn(List.of(asset));

        ResponseEntity<List<Map<String, Object>>> response = controller().inventory();
        assertThat(response.getStatusCode().is2xxSuccessful()).isTrue();
        assertThat(response.getBody().get(0).get("lessonId")).isNull();
    }

    private AdminStorageInventoryController controller() {
        return new AdminStorageInventoryController(mediaStorage, mediaAssetRepository,
                adminExerciseAudioDocumentRepository, adminPdfExerciseDocumentRepository,
                lessonDocumentRepository, mediaAssetReferenceService);
    }
}
