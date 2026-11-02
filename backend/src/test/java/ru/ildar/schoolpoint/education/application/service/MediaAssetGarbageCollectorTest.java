package ru.ildar.schoolpoint.education.application.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.TransactionTemplate;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.media.application.service.MediaStorage;
import ru.ildar.schoolpoint.media.config.MediaGcProperties;
import ru.ildar.schoolpoint.media.domain.model.AssetType;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;
import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetRepository;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("MediaAssetGarbageCollector: mark/grace/delete с финальной перепроверкой")
class MediaAssetGarbageCollectorTest {

    private static final String ORPHAN_KEY = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    private static final String REFERENCED_KEY = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    private static final String PHYSICAL_ORPHAN_KEY = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
    private static final String GHOST_KEY = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

    @Mock
    private MediaAssetRepository mediaAssetRepository;
    @Mock
    private MediaAssetReferenceService referenceService;
    @Mock
    private MediaStorage mediaStorage;

    private MediaAssetGarbageCollector dryRunCollector;
    private MediaAssetGarbageCollector productionCollector;

    @BeforeEach
    void setUp() {
        PlatformTransactionManager txManager = mock(PlatformTransactionManager.class);
        org.mockito.Mockito.lenient().when(txManager.getTransaction(any(TransactionDefinition.class)))
                .thenAnswer(inv -> mock(TransactionStatus.class));
        TransactionTemplate txTemplate = new TransactionTemplate(txManager);
        dryRunCollector = new MediaAssetGarbageCollector(mediaAssetRepository, referenceService,
                mediaStorage, new MediaGcProperties(true, true, Duration.ofDays(30), 10, "0 0 4 * * ?"),
                txTemplate);
        productionCollector = new MediaAssetGarbageCollector(mediaAssetRepository, referenceService,
                mediaStorage, new MediaGcProperties(true, false, Duration.ofDays(30), 10, "0 0 4 * * ?"),
                txTemplate);
    }

    private static MediaAsset asset(String key) {
        return new MediaAsset(mock(Lesson.class), AssetType.AUDIO,
                "track.mp3", key, "audio/mpeg", 120L, "sha256", 1L);
    }

    private static MediaStorage.StorageInventory emptyInventory() {
        return new MediaStorage.StorageInventory(Map.of(), List.of());
    }

    @Test
    @DisplayName("markPhase: unreferenced маркируется, resurrected очищается, остальные не трогаются")
    void markPhaseMarksAndClears() {
        MediaAsset orphan = asset(ORPHAN_KEY);
        MediaAsset resurrected = asset(REFERENCED_KEY);
        resurrected.markOrphaned(Instant.now().minus(Duration.ofDays(40)));
        MediaAsset healthy = asset("eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee");
        when(mediaAssetRepository.findByIsDeletedFalseOrderByIdAsc(any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(orphan, resurrected, healthy),
                        PageRequest.of(0, 10), 3));

        MediaAssetGarbageCollector.MarkResult result = productionCollector.markPhase(
                Set.of(REFERENCED_KEY, healthy.getStorageKey()), 10, Instant.now(), false);

        assertThat(result.marked()).isEqualTo(1);
        assertThat(result.cleared()).isEqualTo(1);
        assertThat(result.scanned()).isEqualTo(3);
        assertThat(result.wouldBeMarked()).isEmpty();
        assertThat(result.wouldBeCleared()).isEmpty();
        assertThat(orphan.getOrphanedAt()).isNotNull();
        assertThat(resurrected.getOrphanedAt()).isNull();
        assertThat(healthy.getOrphanedAt()).isNull();
    }

    @Test
    @DisplayName("markPhase в DRY_RUN не меняет orphaned_at")
    void markPhaseDryRunMutatesNothing() {
        MediaAsset orphan = asset(ORPHAN_KEY);
        when(mediaAssetRepository.findByIsDeletedFalseOrderByIdAsc(any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(orphan), PageRequest.of(0, 10), 1));

        MediaAssetGarbageCollector.MarkResult result =
                dryRunCollector.markPhase(Set.of(), 10, Instant.now(), true);

        assertThat(result.marked()).isZero();
        assertThat(orphan.getOrphanedAt()).isNull();
    }

    @Test
    @DisplayName("deletePhase production: expired + unreferenced + файл есть → delete файла, затем row")
    void deletePhaseDeletesExpiredOrphan() {
        MediaAsset orphan = asset(ORPHAN_KEY);
        orphan.markOrphaned(Instant.now().minus(Duration.ofDays(40)));
        when(mediaAssetRepository.findByIsDeletedFalseAndOrphanedAtBefore(any(Instant.class), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(orphan), PageRequest.of(0, 10), 1));
        when(referenceService.isReferenced(ORPHAN_KEY)).thenReturn(false);
        when(mediaStorage.exists(ORPHAN_KEY)).thenReturn(true, false);
        when(mediaStorage.inventory()).thenReturn(emptyInventory());

        MediaAssetGarbageCollector.DeleteResult result =
                productionCollector.deletePhase(Set.of(), Instant.now().minus(java.time.Duration.ofHours(1)), 10, Instant.now(), false);

        assertThat(result.deletedAssets()).hasSize(1);
        assertThat(result.deletedAssets().get(0).assetUuid()).isEqualTo(ORPHAN_KEY);
        assertThat(result.deletedAssets().get(0).fileState()).isEqualTo("present");
        verify(mediaStorage).delete(ORPHAN_KEY);
        verify(mediaAssetRepository).delete(orphan);
        assertThat(result.errors()).isEmpty();
    }

    @Test
    @DisplayName("deletePhase DRY_RUN: кандидат репортится, ничего не удаляется и не меняется")
    void deletePhaseDryRunReportsOnly() {
        MediaAsset orphan = asset(ORPHAN_KEY);
        orphan.markOrphaned(Instant.now().minus(Duration.ofDays(40)));
        when(mediaAssetRepository.findByIsDeletedFalseAndOrphanedAtBefore(any(Instant.class), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(orphan), PageRequest.of(0, 10), 1));
        when(referenceService.isReferenced(ORPHAN_KEY)).thenReturn(false);
        when(mediaStorage.exists(ORPHAN_KEY)).thenReturn(true);
        when(mediaStorage.inventory()).thenReturn(emptyInventory());

        MediaAssetGarbageCollector.DeleteResult result =
                dryRunCollector.deletePhase(Set.of(), Instant.now(), 10, Instant.now(), true);

        assertThat(result.pendingCandidates()).hasSize(1);
        assertThat(result.deletedAssets()).isEmpty();
        assertThat(orphan.getOrphanedAt()).isNotNull();
        verify(mediaStorage, never()).delete(anyString());
        verify(mediaAssetRepository, never()).delete(any(MediaAsset.class));
    }

    @Test
    @DisplayName("Финальная перепроверка: ссылка вернулась — метка снимается, удаления нет")
    void finalRecheckResurrectsCandidate() {
        MediaAsset orphan = asset(ORPHAN_KEY);
        orphan.markOrphaned(Instant.now().minus(Duration.ofDays(40)));
        when(mediaAssetRepository.findByIsDeletedFalseAndOrphanedAtBefore(any(Instant.class), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(orphan), PageRequest.of(0, 10), 1));
        when(referenceService.isReferenced(ORPHAN_KEY)).thenReturn(true);
        when(mediaStorage.inventory()).thenReturn(emptyInventory());

        MediaAssetGarbageCollector.DeleteResult result =
                productionCollector.deletePhase(Set.of(), Instant.now().minus(java.time.Duration.ofHours(1)), 10, Instant.now(), false);

        assertThat(orphan.getOrphanedAt()).isNull();
        assertThat(result.deletedAssets()).isEmpty();
        assertThat(result.pendingCandidates()).isEmpty();
        verify(mediaStorage, never()).delete(anyString());
        verify(mediaAssetRepository, never()).delete(any(MediaAsset.class));
    }

    @Test
    @DisplayName("Asset без файла + unreferenced + expired → row финализируется, факт фиксируется")
    void missingFileUnreferencedRowFinalized() {
        MediaAsset orphan = asset(ORPHAN_KEY);
        orphan.markOrphaned(Instant.now().minus(Duration.ofDays(40)));
        when(mediaAssetRepository.findByIsDeletedFalseAndOrphanedAtBefore(any(Instant.class), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(orphan), PageRequest.of(0, 10), 1));
        when(referenceService.isReferenced(ORPHAN_KEY)).thenReturn(false);
        when(mediaStorage.exists(ORPHAN_KEY)).thenReturn(false);
        when(mediaStorage.inventory()).thenReturn(emptyInventory());

        MediaAssetGarbageCollector.DeleteResult result =
                productionCollector.deletePhase(Set.of(), Instant.now().minus(java.time.Duration.ofHours(1)), 10, Instant.now(), false);

        verify(mediaAssetRepository).delete(orphan);
        assertThat(result.deletedAssets().get(0).fileState()).isEqualTo("absent");
        assertThat(result.integrityIssues()).anyMatch(issue -> issue.assetUuid().equals(ORPHAN_KEY));
    }

    @Test
    @DisplayName("Physical delete не удался (файл на месте) → row сохраняется, ошибка записана")
    void physicalDeleteFailureKeepsRow() {
        MediaAsset orphan = asset(ORPHAN_KEY);
        orphan.markOrphaned(Instant.now().minus(Duration.ofDays(40)));
        when(mediaAssetRepository.findByIsDeletedFalseAndOrphanedAtBefore(any(Instant.class), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(orphan), PageRequest.of(0, 10), 1));
        when(referenceService.isReferenced(ORPHAN_KEY)).thenReturn(false);
        when(mediaStorage.exists(ORPHAN_KEY)).thenReturn(true, true);
        when(mediaStorage.inventory()).thenReturn(emptyInventory());

        MediaAssetGarbageCollector.DeleteResult result =
                productionCollector.deletePhase(Set.of(), Instant.now().minus(java.time.Duration.ofHours(1)), 10, Instant.now(), false);

        verify(mediaStorage).delete(ORPHAN_KEY);
        verify(mediaAssetRepository, never()).delete(any(MediaAsset.class));
        assertThat(result.deletedAssets()).isEmpty();
        assertThat(result.errors()).anyMatch(message -> message.contains(ORPHAN_KEY));
    }

    @Test
    @DisplayName("Physical orphan со старым mtime удаляется в production, репортится в dry-run")
    void physicalOrphanDeletedInProductionReportedInDryRun() {
        Instant old = Instant.now().minus(Duration.ofDays(60));
        MediaStorage.StorageInventory inventory = new MediaStorage.StorageInventory(
                Map.of(PHYSICAL_ORPHAN_KEY, old), List.of("weird.tmp"));
        when(mediaAssetRepository.findByIsDeletedFalseAndOrphanedAtBefore(any(Instant.class), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(), PageRequest.of(0, 10), 0));
        when(mediaAssetRepository.findByStorageKeyInAndIsDeletedFalse(any()))
                .thenReturn(List.of());
        when(mediaAssetRepository.findByStorageKeyAndIsDeletedFalse(PHYSICAL_ORPHAN_KEY))
                .thenReturn(java.util.Optional.empty());
        when(mediaStorage.inventory()).thenReturn(inventory);
        when(mediaStorage.exists(PHYSICAL_ORPHAN_KEY)).thenReturn(false);

        MediaAssetGarbageCollector.DeleteResult production =
                productionCollector.deletePhase(Set.of(), Instant.now().minus(java.time.Duration.ofHours(1)), 10, Instant.now(), false);

        assertThat(production.deletedPhysicalOrphans()).hasSize(1);
        assertThat(production.deletedPhysicalOrphans().get(0).storageKey()).isEqualTo(PHYSICAL_ORPHAN_KEY);
        assertThat(production.unknownLocations()).containsExactly("weird.tmp");
        verify(mediaStorage).delete(PHYSICAL_ORPHAN_KEY);

        MediaAssetGarbageCollector.DeleteResult dryRun =
                dryRunCollector.deletePhase(Set.of(), Instant.now(), 10, Instant.now(), true);

        assertThat(dryRun.reportedPhysicalOrphans()).hasSize(1);
        assertThat(dryRun.deletedPhysicalOrphans()).isEmpty();
    }

    @Test
    @DisplayName("Свежий physical orphan (возможен in-flight upload) пропускается")
    void freshPhysicalOrphanSkipped() {
        MediaStorage.StorageInventory inventory = new MediaStorage.StorageInventory(
                Map.of(PHYSICAL_ORPHAN_KEY, Instant.now()), List.of());
        when(mediaAssetRepository.findByIsDeletedFalseAndOrphanedAtBefore(any(Instant.class), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(), PageRequest.of(0, 10), 0));
        when(mediaAssetRepository.findByStorageKeyInAndIsDeletedFalse(any()))
                .thenReturn(List.of());
        when(mediaStorage.inventory()).thenReturn(inventory);

        MediaAssetGarbageCollector.DeleteResult result =
                productionCollector.deletePhase(Set.of(), Instant.now().minus(java.time.Duration.ofHours(1)), 10, Instant.now(), false);

        assertThat(result.deletedPhysicalOrphans()).isEmpty();
        assertThat(result.reportedPhysicalOrphans()).isEmpty();
        verify(mediaStorage, never()).delete(anyString());
    }

    @Test
    @DisplayName("Referenced ключ без файла → integrity issue, row не удаляется")
    void referencedMissingFileReportedAndKept() {
        when(mediaAssetRepository.findByIsDeletedFalseAndOrphanedAtBefore(any(Instant.class), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(), PageRequest.of(0, 10), 0));
        when(mediaStorage.inventory()).thenReturn(emptyInventory());

        MediaAssetGarbageCollector.DeleteResult result = productionCollector.deletePhase(
                Set.of(GHOST_KEY), Instant.now(), 10, Instant.now(), false);

        assertThat(result.integrityIssues()).anyMatch(issue -> issue.assetUuid().equals(GHOST_KEY));
        verify(mediaAssetRepository, never()).delete(any(MediaAsset.class));
    }

    @Test
    @DisplayName("Пустой прогон: нули, без ошибок и удалений")
    void emptyRunIsNoop() {
        when(mediaAssetRepository.findByIsDeletedFalseAndOrphanedAtBefore(any(Instant.class), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(), PageRequest.of(0, 10), 0));
        when(mediaStorage.inventory()).thenReturn(emptyInventory());

        MediaAssetGarbageCollector.DeleteResult result =
                productionCollector.deletePhase(Set.of(), Instant.now().minus(java.time.Duration.ofHours(1)), 10, Instant.now(), false);

        assertThat(result.deletedAssets()).isEmpty();
        assertThat(result.errors()).isEmpty();
        verify(mediaStorage, never()).delete(anyString());
    }

    @Test
    @DisplayName("DRY_RUN показывает would-be-marked без мутации orphaned_at")
    void dryRunReportsWouldBeMarkedWithoutMutation() {
        MediaAsset orphan = asset(ORPHAN_KEY);
        MediaAsset referenced = asset(REFERENCED_KEY);
        when(mediaAssetRepository.findByIsDeletedFalseOrderByIdAsc(any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(orphan, referenced),
                        PageRequest.of(0, 10), 2));

        MediaAssetGarbageCollector.MarkResult result =
                dryRunCollector.markPhase(Set.of(REFERENCED_KEY), 10, Instant.now(), true);

        assertThat(result.marked()).isZero();
        assertThat(result.cleared()).isZero();
        assertThat(result.wouldBeMarked()).containsExactly(ORPHAN_KEY);
        assertThat(result.wouldBeCleared()).isEmpty();
        assertThat(orphan.getOrphanedAt()).isNull();
        verify(mediaAssetRepository, never()).delete(any(MediaAsset.class));
    }

    @Test
    @DisplayName("DRY_RUN показывает would-be-cleared без снятия метки")
    void dryRunReportsWouldBeClearedWithoutMutation() {
        MediaAsset resurrected = asset(REFERENCED_KEY);
        resurrected.markOrphaned(Instant.now().minus(Duration.ofDays(40)));
        when(mediaAssetRepository.findByIsDeletedFalseOrderByIdAsc(any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(resurrected), PageRequest.of(0, 10), 1));

        MediaAssetGarbageCollector.MarkResult result =
                dryRunCollector.markPhase(Set.of(REFERENCED_KEY), 10, Instant.now(), true);

        assertThat(result.wouldBeCleared()).containsExactly(REFERENCED_KEY);
        assertThat(result.wouldBeMarked()).isEmpty();
        assertThat(resurrected.getOrphanedAt()).isNotNull();
    }

    @Test
    @DisplayName("DRY_RUN превью пагинировано и покрывает shared/Lesson+Exercise ссылки")
    void dryRunPreviewPaginatedAndShared() {
        MediaAsset orphan1 = asset(ORPHAN_KEY);
        MediaAsset orphan2 = asset("eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee");
        MediaAsset shared = asset(REFERENCED_KEY);
        when(mediaAssetRepository.findByIsDeletedFalseOrderByIdAsc(any(Pageable.class)))
                .thenReturn(
                        new PageImpl<>(List.of(orphan1, shared), PageRequest.of(0, 2), 3),
                        new PageImpl<>(List.of(orphan2), PageRequest.of(1, 2), 3));

        MediaAssetGarbageCollector.MarkResult result =
                dryRunCollector.markPhase(Set.of(REFERENCED_KEY), 2, Instant.now(), true);

        assertThat(result.wouldBeMarked()).containsExactlyInAnyOrder(
                ORPHAN_KEY, "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee");
        assertThat(orphan1.getOrphanedAt()).isNull();
        assertThat(orphan2.getOrphanedAt()).isNull();
        verify(mediaAssetRepository, never()).delete(any(MediaAsset.class));
        verify(mediaStorage, never()).delete(anyString());
    }

    @Test
    @DisplayName("collectOnce в DRY_RUN: сквозной прогон без мутаций, с would-be превью")
    void collectOnceDryRunEndToEnd() {
        MediaAsset orphan = asset(ORPHAN_KEY);
        when(referenceService.findAllReferencedKeys(10)).thenReturn(Set.of());
        when(mediaAssetRepository.findByIsDeletedFalseOrderByIdAsc(any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(orphan), PageRequest.of(0, 10), 1));
        when(mediaAssetRepository.findByIsDeletedFalseAndOrphanedAtBefore(any(Instant.class), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(), PageRequest.of(0, 10), 0));
        when(mediaStorage.inventory()).thenReturn(emptyInventory());

        MediaAssetGarbageCollector.GcReport report = dryRunCollector.collectOnce();

        assertThat(report.dryRun()).isTrue();
        assertThat(report.markedCount()).isZero();
        assertThat(report.scannedCount()).isEqualTo(1);
        assertThat(report.wouldBeMarked()).containsExactly(ORPHAN_KEY);
        assertThat(report.wouldBeCleared()).isEmpty();
        assertThat(orphan.getOrphanedAt()).isNull();
        assertThat(report.errors()).isEmpty();
        verify(mediaStorage, never()).delete(anyString());
        verify(mediaAssetRepository, never()).delete(any(MediaAsset.class));
    }
}
