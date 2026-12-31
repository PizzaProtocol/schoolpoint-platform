package ru.ildar.schoolpoint.media.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.common.util.SearchPatternUtil;
import ru.ildar.schoolpoint.context.SchoolContext;
import ru.ildar.schoolpoint.education.application.port.out.ExerciseAudioDocumentPersistencePort;
import ru.ildar.schoolpoint.education.application.port.out.ExercisePersistencePort;
import ru.ildar.schoolpoint.education.application.service.LessonAccessGuard;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;
import ru.ildar.schoolpoint.media.application.dto.ImportedLessonAudioDto;
import ru.ildar.schoolpoint.media.application.dto.LessonAudioAssetDto;
import ru.ildar.schoolpoint.media.application.dto.MediaAssetResponse;
import ru.ildar.schoolpoint.media.domain.model.AssetType;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;
import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetRepository;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Единственное место построения {@link MediaAssetResponse} (read side).
 */
@Service
@RequiredArgsConstructor
public class MediaAssetQueryService {

    private final MediaAssetRepository mediaAssetRepository;
    private final EducationLessonRepository lessonRepository;
    private final ExerciseAudioDocumentPersistencePort exerciseAudioDocumentPort;
    private final ExercisePersistencePort exercisePersistencePort;
    private final SchoolContext schoolContext;
    private final LessonAccessGuard lessonAccessGuard;

    public MediaAssetResponse toResponse(MediaAsset asset) {
        return new MediaAssetResponse(
                asset.getId(),
                asset.getLesson().getId(),
                asset.getAssetType(),
                asset.getOriginalName(),
                asset.getMimeType(),
                asset.getSizeBytes(),
                asset.getSha256(),
                asset.getCreatedAt(),
                asset.getStorageKey());
    }

    public ImportedLessonAudioDto toImportedLessonAudioDto(MediaAsset asset) {
        return new ImportedLessonAudioDto(
                asset.getId(),
                asset.getLesson().getId(),
                asset.getAssetType(),
                asset.getOriginalName(),
                asset.getMimeType(),
                asset.getSizeBytes(),
                asset.getStorageKey(),
                asset.getStorageKey(),
                asset.getEffectiveTitle(),
                asset.getSha256(),
                asset.getCreatedAt());
    }

    public MediaAsset requireAsset(Long assetId) {
        return mediaAssetRepository.findByIdAndIsDeletedFalse(assetId)
                .orElseThrow(() -> new NotFoundException("Media asset not found: " + assetId));
    }

    /**
     * Resolves an asset by its server-generated storage key with PESSIMISTIC_WRITE lock.
     *
     * @throws NotFoundException no non-deleted asset owns this storage key
     */
    public MediaAsset requireAssetByStorageKey(String storageKey) {
        return mediaAssetRepository.findByStorageKeyAndIsDeletedFalse(storageKey)
                .orElseThrow(() -> new NotFoundException("Media asset not found for storage key: " + storageKey));
    }

    /**
     * Locking variant for concurrent-safe reference creation.
     */
    public MediaAsset requireAssetByStorageKeyWithLock(String storageKey) {
        return mediaAssetRepository.findByStorageKeyWithLock(storageKey)
                .orElseThrow(() -> new NotFoundException("Media asset not found for storage key: " + storageKey));
    }

    /**
     * Lesson-less uploads of the user for the attach picker (e.g. exercise
     * audio). Only own uploads; assets shared via other exercises are resolved
     * by the calling module through its own visibility rules.
     *
     * @param searchPattern nullable {@code LIKE} pattern (see
     *                      {@code SearchPatternUtil}), {@code null} disables filtering
     */
    public List<MediaAsset> findAvailableUploads(Long userId, AssetType assetType, String searchPattern) {
        return mediaAssetRepository.findAvailableUploads(userId, assetType, searchPattern);
    }

    /**
     * Candidates for the lesson-editor existing-audio picker: the caller's own
     * lesson-less {@code AUDIO} uploads plus — when a {@code lessonId} is
     * supplied — the {@code AUDIO} assets already owned by that lesson.
     * <p>
     * The lesson (when given) must exist and be editable (archived lessons are
     * rejected — fail closed, same rule as the upload pipeline). The raw search
     * string is normalized here into a safe {@code LIKE} pattern
     * ({@link SearchPatternUtil}), the single normalization point for this
     * endpoint.
     */
    public List<MediaAsset> findAvailableAudioForLessonPicker(Long userId, Long lessonId, String rawSearch) {
        String pattern = SearchPatternUtil.normalizeSearchPattern(rawSearch);
        Map<String, MediaAsset> byStorageKey = new LinkedHashMap<>();
        for (MediaAsset asset : mediaAssetRepository.findAvailableUploads(userId, AssetType.AUDIO, pattern)) {
            byStorageKey.putIfAbsent(asset.getStorageKey(), asset);
        }
        if (lessonId != null) {
            Lesson lesson = lessonRepository.findByIdAndIsDeletedFalse(lessonId)
                    .orElseThrow(() -> new NotFoundException("Lesson not found: " + lessonId));
            lesson.ensureEditable();
            for (MediaAsset asset : mediaAssetRepository.findLessonAssets(lessonId, AssetType.AUDIO, pattern)) {
                byStorageKey.putIfAbsent(asset.getStorageKey(), asset);
            }
        }
        // Shared exercise audio: assets referenced by active audio documents of
        // exercises visible to the caller (same visibility predicate as
        // ExerciseAudioService.listAvailableAudioAssets).
        Long schoolId = schoolContext.getCurrent().map(ctx -> ctx.id()).orElse(null);
        List<Long> visibleExerciseIds = new ArrayList<>();
        for (Long candidateId : exerciseAudioDocumentPort.findDistinctExerciseIdsWithActiveAudio()) {
            if (exercisePersistencePort
                    .findByIdAndSchoolIdVisible(candidateId, schoolId, userId)
                    .isPresent()) {
                visibleExerciseIds.add(candidateId);
            }
        }
        if (!visibleExerciseIds.isEmpty()) {
            for (MediaAsset asset : exerciseAudioDocumentPort
                    .findActiveAssetsByExerciseIds(visibleExerciseIds, AssetType.AUDIO, pattern)) {
                if (asset != null && !Boolean.TRUE.equals(asset.getIsDeleted())) {
                    byStorageKey.putIfAbsent(asset.getStorageKey(), asset);
                }
            }
        }
        // Content-level dedupe: lesson copies, lesson-less uploads and shared
        // exercise assets may reference the same physical file under different
        // storage keys. Collapse by sha256 (fallback originalName+sizeBytes),
        // preferring the copy already owned by the requested lesson, else the
        // newest row.
        Map<String, MediaAsset> byContent = new LinkedHashMap<>();
        for (MediaAsset asset : byStorageKey.values()) {
            String contentKey = contentDedupeKey(asset);
            MediaAsset current = byContent.get(contentKey);
            if (current == null || isPreferredAudioCandidate(asset, current, lessonId)) {
                byContent.put(contentKey, asset);
            }
        }
        List<MediaAsset> result = new ArrayList<>(byContent.values());
        result.sort(Comparator
                .comparing((MediaAsset a) -> a.getEffectiveTitle().toLowerCase(Locale.ROOT))
                .thenComparing(MediaAsset::getStorageKey));
        return result;
    }

    private static String contentDedupeKey(MediaAsset asset) {
        String sha = asset.getSha256();
        if (sha != null && !sha.isBlank()) {
            return "sha256:" + sha;
        }
        String name = asset.getOriginalName() == null ? "" : asset.getOriginalName().toLowerCase(Locale.ROOT);
        Long size = asset.getSizeBytes();
        return "name:" + name + "|" + (size == null ? "" : size);
    }

    private static boolean isPreferredAudioCandidate(MediaAsset candidate, MediaAsset current, Long lessonId) {
        boolean candidateOwned = isLessonOwned(candidate, lessonId);
        boolean currentOwned = isLessonOwned(current, lessonId);
        if (candidateOwned != currentOwned) {
            return candidateOwned;
        }
        Long candidateId = candidate.getId();
        Long currentId = current.getId();
        if (candidateId != null && currentId != null) {
            return candidateId > currentId;
        }
        return false;
    }

    private static boolean isLessonOwned(MediaAsset asset, Long lessonId) {
        return lessonId != null
                && asset.getLesson() != null
                && lessonId.equals(asset.getLesson().getId());
    }

    /**
     * Lists AUDIO assets owned by a lesson for the lesson "Аудио урока" section.
     * Read access is enforced with the canonical lesson visibility guard.
     */
    public List<LessonAudioAssetDto> listLessonAudioAssets(Long lessonId, Long currentUserId) {
        Lesson lesson = lessonAccessGuard.requireLessonReadableByLessonId(lessonId, currentUserId);
        return mediaAssetRepository.findByLessonIdAndIsDeletedFalse(lesson.getId()).stream()
                .filter(asset -> asset.getAssetType() == AssetType.AUDIO)
                .sorted(Comparator.comparing(
                        MediaAsset::getCreatedAt,
                        Comparator.nullsLast(Comparator.naturalOrder())))
                .map(asset -> new LessonAudioAssetDto(
                        asset.getId(),
                        lesson.getId(),
                        asset.getStorageKey(),
                        asset.getEffectiveTitle(),
                        asset.getOriginalName(),
                        asset.getMimeType(),
                        asset.getSizeBytes(),
                        asset.getCreatedAt()))
                .toList();
    }
}