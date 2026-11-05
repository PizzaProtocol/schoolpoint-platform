package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import ru.ildar.schoolpoint.authorization.exception.AccessDeniedException;
import ru.ildar.schoolpoint.authorization.security.model.PermissionCode;
import ru.ildar.schoolpoint.authorization.security.service.PermissionResolver;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.common.util.SearchPatternUtil;
import ru.ildar.schoolpoint.context.SchoolContext;
import ru.ildar.schoolpoint.education.application.dto.audio.AvailableAudioAssetDto;
import ru.ildar.schoolpoint.education.application.dto.audio.ExerciseAudioDocumentDto;
import ru.ildar.schoolpoint.education.application.port.out.ExerciseAudioDocumentPersistencePort;
import ru.ildar.schoolpoint.education.application.port.out.ExercisePersistencePort;
import ru.ildar.schoolpoint.education.domain.document.BlockAssetTypes;
import ru.ildar.schoolpoint.education.domain.document.BlockType;
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.education.domain.model.ExerciseStatus;
import ru.ildar.schoolpoint.education.domain.model.audio.ExerciseAudioDocumentEntity;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.StringAuditDetails;
import ru.ildar.schoolpoint.media.application.service.MediaAssetQueryService;
import ru.ildar.schoolpoint.media.application.service.MediaUploadService;
import ru.ildar.schoolpoint.media.domain.model.AssetType;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;
import ru.ildar.schoolpoint.user.application.port.out.UserQueryPort;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Application service for Exercise-level audio resources (Phase 6.1).
 * <p>
 * Exercise Audio is a sidecar resource ({@code Exercise 1:N ExerciseAudioDocument}),
 * mirroring the {@code PdfFieldService} conventions without pages/fields: school-context
 * scoping, DRAFT-owner enforcement, system-exercise permission gating, lesson-less
 * media ownership, and canonical {@link BlockAssetTypes} type integrity
 * ({@code AUDIO → AUDIO}). There is intentionally NO question linkage.
 */
@Service
@RequiredArgsConstructor
public class ExerciseAudioService {

    private final ExerciseAudioDocumentPersistencePort audioDocumentPort;
    private final ExercisePersistencePort exercisePersistencePort;
    private final UserQueryPort userQueryPort;
    private final SchoolContext schoolContext;
    private final PermissionResolver permissionResolver;
    private final MediaAssetQueryService mediaAssetQueryService;
    private final MediaUploadService mediaUploadService;
    private final Audit audit;

    // ── Read ─────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public List<ExerciseAudioDocumentDto> listDocuments(Long exerciseId, Long currentUserId) {
        requireExerciseVisible(exerciseId, currentUserId);
        return audioDocumentPort.findForAuthoringByExerciseId(exerciseId).stream()
                .map(this::mapDocumentToDto)
                .toList();
    }

    @Transactional(readOnly = true)
    public ExerciseAudioDocumentDto getDocument(Long exerciseId, UUID audioId, Long currentUserId) {
        requireExerciseVisible(exerciseId, currentUserId);
        return mapDocumentToDto(requireDocumentInExercise(exerciseId, audioId));
    }

    /**
     * Student-safe list of Exercise audio resources for the solve flow.
     * <p>
     * Uses the same visibility predicate as the authoring list and as
     * {@code PdfExerciseAnswerService.listStudentDocuments}: DRAFT exercises
     * are owner-only, PRIVATE non-DRAFT exercises are owner-only, all other
     * visibility scopes are visible within the school. The coarse permission
     * ({@code EXERCISE_VIEW} or {@code QUESTION_ANSWER}) is enforced on the
     * controller, mirroring {@code PdfExerciseFieldController}.
     */
    @Transactional(readOnly = true)
    public List<ExerciseAudioDocumentDto> listStudentDocuments(Long exerciseId, Long currentUserId) {
        requireExerciseVisible(exerciseId, currentUserId);
        return audioDocumentPort.findByExerciseIdAndIsDeletedFalseOrderBySortOrder(exerciseId).stream()
                .filter(doc -> doc.getBinaryAvailable() && !doc.getIsDeleted())
                .map(this::mapDocumentToDto)
                .toList();
    }

    /**
     * Picker for the attach flow: lesson-less {@code AUDIO} assets the caller
     * may attach to the exercise.
     * <p>
     * Candidates mirror {@code requireAssetAvailableToUser} exactly — own
     * uploads plus assets referenced by active audio documents of exercises
     * visible to the caller (same visibility predicate as exercise reads, so
     * DRAFT/PRIVATE stay owner-only). Type, lesson-less context and
     * non-deleted state are enforced in the queries; the attach endpoint
     * re-validates everything per asset. Exercise edit authorization runs
     * FIRST, like the upload/attach flows.
     * <p>
     * {@code alreadyAttached} marks assets bound to the requesting exercise;
     * re-attach stays allowed (shared-asset semantics), the flag is UX-only.
     */
    @Transactional(readOnly = true)
    public List<AvailableAudioAssetDto> listAvailableAudioAssets(Long exerciseId, String search,
                                                                Long currentUserId) {
        requireExerciseEditable(exerciseId, currentUserId);
        AssetType expected = BlockAssetTypes.expectedFor(BlockType.AUDIO)
                .orElseThrow(() -> new IllegalStateException(
                        "No expected asset type for block type: " + BlockType.AUDIO));
        String pattern = SearchPatternUtil.normalizeSearchPattern(search);

        Map<String, MediaAsset> byStorageKey = new LinkedHashMap<>();
        for (MediaAsset asset : mediaAssetQueryService.findAvailableUploads(currentUserId, expected, pattern)) {
            byStorageKey.putIfAbsent(asset.getStorageKey(), asset);
        }
        Long schoolId = resolveSchoolId();
        List<Long> visibleExerciseIds = new ArrayList<>();
        for (Long candidateId : audioDocumentPort.findDistinctExerciseIdsWithActiveAudio()) {
            if (exercisePersistencePort
                    .findByIdAndSchoolIdVisible(candidateId, schoolId, currentUserId)
                    .isPresent()) {
                visibleExerciseIds.add(candidateId);
            }
        }
        if (!visibleExerciseIds.isEmpty()) {
            for (MediaAsset asset : audioDocumentPort.findActiveAssetsByExerciseIds(
                    visibleExerciseIds, expected, pattern)) {
                byStorageKey.putIfAbsent(asset.getStorageKey(), asset);
            }
        }

        Set<String> attachedKeys = new HashSet<>();
        for (ExerciseAudioDocumentEntity doc
                : audioDocumentPort.findByExerciseIdAndIsDeletedFalseOrderBySortOrder(exerciseId)) {
            attachedKeys.add(doc.getMediaAsset().getStorageKey());
        }

        List<AvailableAudioAssetDto> result = new ArrayList<>(byStorageKey.size());
        for (MediaAsset asset : byStorageKey.values()) {
            result.add(new AvailableAudioAssetDto(
                    asset.getStorageKey(),
                    asset.getOriginalName(),
                    asset.getSizeBytes(),
                    asset.getMimeType(),
                    attachedKeys.contains(asset.getStorageKey())));
        }
        result.sort(Comparator
                .comparing((AvailableAudioAssetDto d) -> d.title().toLowerCase(Locale.ROOT))
                .thenComparing(AvailableAudioAssetDto::assetStorageKey));
        return result;
    }

    // ── Write ────────────────────────────────────────────────────────────

    /**
     * Creates an Exercise audio document from an uploaded audio file.
     * <p>
     * Ordering guarantee (Phase 6.2 review): object-level Exercise authorization
     * runs FIRST — no physical file and no {@code MediaAsset} is created for
     * callers without edit access. Only after {@code requireExerciseEditable}
     * succeeds does the upload happen, followed by asset-type validation and
     * document persistence.
     * <p>
     * The new document is appended at the end ({@code sort_order = active count});
     * explicit positioning is done via {@link #reorderDocuments}. Duplicate references
     * to the same asset are allowed (shared-asset semantics, GC-protected while any
     * reference is active).
     */
    @Transactional
    public ExerciseAudioDocumentDto createDocument(Long exerciseId, MultipartFile file,
                                                   String title, Long currentUserId) {
        Exercise exercise = requireExerciseEditable(exerciseId, currentUserId);

        MediaAsset mediaAsset = mediaUploadService.uploadExerciseAudio(file, currentUserId);
        requireCompatibleAsset(mediaAsset);

        int sortOrder = audioDocumentPort.findByExerciseIdAndIsDeletedFalseOrderBySortOrder(exerciseId).size();
        ExerciseAudioDocumentEntity document =
                new ExerciseAudioDocumentEntity(exercise, mediaAsset, sortOrder, currentUserId, title);
        ExerciseAudioDocumentEntity saved;
        try {
            saved = audioDocumentPort.save(document);
        } catch (IllegalArgumentException e) {
            throw new BusinessException(e.getMessage());
        }
        audit.record()
                .custom(AuditEventType.MEDIA_ASSET_ATTACHED,
                        "MEDIA_ASSET", String.valueOf(mediaAsset.getId()), mediaAsset.getOriginalName(),
                        new StringAuditDetails("{\"linkType\":\"AUDIO_DOCUMENT\",\"targetEntityId\":\"" + exerciseId + "\"}"))
                .by(currentUserId, null, null, null)
                .commit();
        return mapDocumentToDto(saved);
    }

    /**
     * Attaches an existing {@link MediaAsset} as an Exercise audio document.
     * <p>
     * No bytes are transferred: the document references the asset by its opaque
     * server-generated storage key. Object-level Exercise authorization runs
     * FIRST (same {@code requireExerciseEditable} as the upload flow), then the
     * asset is resolved (unknown or deleted storage key → 404 — UUID knowledge
     * alone grants nothing), then type/context compatibility
     * ({@code requireCompatibleAsset}) and per-user availability
     * ({@code requireAssetAvailableToUser}) are enforced.
     * <p>
     * The new document is appended at the end ({@code sort_order = active count});
     * explicit positioning is done via {@link #reorderDocuments}. Duplicate references
     * to the same asset are allowed (shared-asset semantics, GC-protected while any
     * reference is active).
     */
    @Transactional
    public ExerciseAudioDocumentDto attachDocument(Long exerciseId, String assetStorageKey,
                                                   String title, Long currentUserId) {
        Exercise exercise = requireExerciseEditable(exerciseId, currentUserId);

        MediaAsset mediaAsset = mediaAssetQueryService.requireAssetByStorageKeyWithLock(assetStorageKey);
        if (mediaAsset.isDeleted()) {
            throw new NotFoundException("Media asset not found: " + assetStorageKey);
        }
        requireCompatibleAsset(mediaAsset);
        requireAssetAvailableToUser(mediaAsset, currentUserId);

        int sortOrder = audioDocumentPort.findByExerciseIdAndIsDeletedFalseOrderBySortOrder(exerciseId).size();
        ExerciseAudioDocumentEntity document =
                new ExerciseAudioDocumentEntity(exercise, mediaAsset, sortOrder, currentUserId, title);
        ExerciseAudioDocumentEntity saved;
        try {
            saved = audioDocumentPort.save(document);
        } catch (IllegalArgumentException e) {
            throw new BusinessException(e.getMessage());
        }
        audit.record()
                .custom(AuditEventType.MEDIA_ASSET_ATTACHED,
                        "MEDIA_ASSET", String.valueOf(mediaAsset.getId()), mediaAsset.getOriginalName(),
                        new StringAuditDetails("{\"linkType\":\"AUDIO_DOCUMENT\",\"targetEntityId\":\"" + exerciseId + "\"}"))
                .by(currentUserId, null, null, null)
                .commit();
        return mapDocumentToDto(saved);
    }

    @Transactional
    public ExerciseAudioDocumentDto updateDocumentTitle(Long exerciseId, UUID audioId,
                                                        String rawTitle, Long currentUserId) {
        requireExerciseEditable(exerciseId, currentUserId);
        ExerciseAudioDocumentEntity document = requireDocumentInExercise(exerciseId, audioId);
        String trimmed = rawTitle == null ? "" : rawTitle.trim();
        if (trimmed.isEmpty()) {
            throw new BusinessException("title must not be blank");
        }
        if (trimmed.length() > 255) {
            throw new BusinessException("title must be at most 255 characters");
        }
        try {
            document.updateTitle(trimmed, currentUserId);
        } catch (IllegalArgumentException e) {
            throw new BusinessException(e.getMessage());
        }
        return mapDocumentToDto(audioDocumentPort.save(document));
    }

    /**
     * Replaces the binary of an audio document with a newly uploaded AUDIO file.
     * <p>
     * Ordering guarantee (Phase 6.2 review): {@code requireExerciseEditable} and
     * {@code requireDocumentInExercise} run BEFORE the upload — unauthorized callers
     * create neither a physical file nor a {@code MediaAsset}.
     * The previous asset is NOT deleted: it becomes a GC orphan candidate and follows
     * the standard orphan/grace-period/final-reference-check lifecycle.
     */
    @Transactional
    public ExerciseAudioDocumentDto updateDocumentFile(Long exerciseId, UUID audioId,
                                                       MultipartFile file, Long currentUserId) {
        requireExerciseEditable(exerciseId, currentUserId);
        ExerciseAudioDocumentEntity document = requireDocumentInExercise(exerciseId, audioId);
        MediaAsset newAsset = mediaUploadService.uploadExerciseAudio(file, currentUserId);
        requireCompatibleAsset(newAsset);
        document.updateFile(newAsset, currentUserId);
        return mapDocumentToDto(audioDocumentPort.save(document));
    }

    /**
     * Persists the desired audio order. {@code audioIds} must contain exactly the set
     * of active audio documents of the exercise; dense positions {@code 0..n-1} are
     * assigned in list order.
     */
    @Transactional
    public List<ExerciseAudioDocumentDto> reorderDocuments(Long exerciseId, List<UUID> audioIds,
                                                           Long currentUserId) {
        requireExerciseEditable(exerciseId, currentUserId);
        if (audioIds == null || audioIds.isEmpty()) {
            throw new BusinessException("audioIds must not be empty");
        }
        Set<UUID> unique = new HashSet<>(audioIds);
        if (unique.size() != audioIds.size()) {
            throw new BusinessException("audioIds must not contain duplicates");
        }
        List<ExerciseAudioDocumentEntity> active =
                audioDocumentPort.findByExerciseIdAndIsDeletedFalseOrderBySortOrder(exerciseId);
        Set<UUID> activeIds = new HashSet<>();
        for (ExerciseAudioDocumentEntity doc : active) {
            activeIds.add(doc.getId());
        }
        if (!unique.equals(activeIds)) {
            throw new BusinessException("audioIds must contain exactly the active audio documents of exercise "
                    + exerciseId);
        }
        List<ExerciseAudioDocumentDto> result = new ArrayList<>(audioIds.size());
        for (int i = 0; i < audioIds.size(); i++) {
            UUID audioId = audioIds.get(i);
            ExerciseAudioDocumentEntity document = requireDocumentInExercise(exerciseId, audioId);
            try {
                document.updateSortOrder(i, currentUserId);
            } catch (IllegalArgumentException e) {
                throw new BusinessException(e.getMessage());
            }
            result.add(mapDocumentToDto(audioDocumentPort.save(document)));
        }
        return result;
    }

    @Transactional
    public void deleteDocument(Long exerciseId, UUID audioId, Long currentUserId) {
        requireExerciseEditable(exerciseId, currentUserId);

        // Ищем документ в упражнении (включая tombstone)
        ExerciseAudioDocumentEntity document = audioDocumentPort.findByIdAndExerciseId(audioId, exerciseId)
                .orElseThrow(() -> new NotFoundException(
                        "Exercise audio not found: " + audioId + " in exercise " + exerciseId));

        // Если документ уже был удален администратором (Tombstone) — физически удаляем карточку из упражнения
        if (Boolean.TRUE.equals(document.getIsDeleted()) 
                || Boolean.FALSE.equals(document.getBinaryAvailable()) 
                || document.getMediaAsset() == null) {
            audioDocumentPort.delete(document);
            return;
        }

        // Иначе это обычное удаление активного файла учителем (soft-delete)
        document.markDeleted(currentUserId);
        ExerciseAudioDocumentEntity saved = audioDocumentPort.save(document);

        audit.record()
                .custom(AuditEventType.MEDIA_ASSET_DETACHED,
                        "MEDIA_ASSET", String.valueOf(saved.getMediaAsset() != null ? saved.getMediaAsset().getId() : null),
                        saved.getMediaAsset() != null ? saved.getMediaAsset().getOriginalName() : null,
                        new StringAuditDetails("{\"linkType\":\"AUDIO_DOCUMENT\",\"targetEntityId\":\"" + exerciseId + "\"}"))
                .by(currentUserId, null, null, null)
                .commit();
    }

    // ── Authorization ────────────────────────────────────────────────────

    private Exercise requireExerciseVisible(Long exerciseId, Long currentUserId) {
        Long schoolId = resolveSchoolId();
        return exercisePersistencePort.findByIdAndSchoolIdVisible(exerciseId, schoolId, currentUserId)
                .orElseThrow(() -> new NotFoundException("Exercise not found: " + exerciseId));
    }

    private Exercise requireExerciseEditable(Long exerciseId, Long userId) {
        Long schoolId = resolveSchoolId();
        Exercise exercise = exercisePersistencePort.findByIdAndSchoolId(exerciseId, schoolId)
                .orElseThrow(() -> new NotFoundException("Exercise not found: " + exerciseId));

        if (exercise.getSchoolId() == null) {
            if (!canEditSystemExercises()) {
                throw new AccessDeniedException("System exercises are read-only");
            }
            return exercise;
        }

        if (exercise.getStatus() == ExerciseStatus.DRAFT) {
            if (!exercise.getCreatedBy().equals(userId)) {
                throw new AccessDeniedException("Draft exercises can only be modified by their owner");
            }
        }
        return exercise;
    }

    private boolean canEditSystemExercises() {
        return permissionResolver.hasAnyPermission(
                PermissionCode.EXERCISE_SYSTEM_EDIT,
                PermissionCode.SYSTEM_ADMIN_EDIT);
    }

    private Long resolveSchoolId() {
        return schoolContext.getCurrent()
                .map(ctx -> ctx.id())
                .orElse(null);
    }

    // ── Document lookup ──────────────────────────────────────────────────

    private ExerciseAudioDocumentEntity requireDocumentInExercise(Long exerciseId, UUID audioId) {
        return audioDocumentPort.findByIdAndExerciseId(audioId, exerciseId)
                .orElseThrow(() -> new NotFoundException(
                        "Exercise audio not found: " + audioId + " in exercise " + exerciseId));
    }

    // ── Validation ───────────────────────────────────────────────────────

    /**
     * Canonical Exercise audio asset integrity (Phase 6.1, mirrors Phase 5.6
     * {@code PdfFieldService.requireCompatibleAsset} for PDF/IMAGE).
     * <p>
     * Every media reference of an Exercise audio document must satisfy, before the
     * document is persisted:
     * <ol>
     *   <li>ownership/context: Exercise media is explicitly NOT owned by any
     *       lesson — lesson-bound assets are rejected;</li>
     *   <li>type: the persisted {@code MediaAsset.assetType} must be {@code AUDIO}
     *       (canonical {@link BlockAssetTypes} mapping {@code AUDIO → AUDIO}).
     *       The persisted asset type is authoritative; client MIME is never trusted.</li>
     * </ol>
     */
    /**
     * Per-user availability of an existing asset for attachment.
     * <p>
     * Lesson-less exercise assets carry no school or lesson scope, so the
     * storage key alone must never authorize attachment. An asset is available
     * to the caller iff it was uploaded by the caller, or it is referenced by
     * at least one ACTIVE audio document whose owning exercise is visible to
     * the caller (same visibility predicate as exercise reads — DRAFT/PRIVATE
     * stay owner-only). Anything else → deny by default.
     */
    private void requireAssetAvailableToUser(MediaAsset asset, Long currentUserId) {
        if (asset.getCreatedBy() != null && asset.getCreatedBy().equals(currentUserId)) {
            return;
        }
        List<ExerciseAudioDocumentEntity> references =
                audioDocumentPort.findActiveByStorageKey(asset.getStorageKey());
        Long schoolId = resolveSchoolId();
        for (ExerciseAudioDocumentEntity reference : references) {
            Long referencedExerciseId = reference.getExercise().getId();
            if (exercisePersistencePort
                    .findByIdAndSchoolIdVisible(referencedExerciseId, schoolId, currentUserId)
                    .isPresent()) {
                return;
            }
        }
        throw new AccessDeniedException("Media asset is not available to the current user");
    }

    private static void requireCompatibleAsset(MediaAsset asset) {
        if (asset.getLesson() != null) {
            throw new BusinessException("Media asset " + asset.getId()
                    + " is owned by a lesson and cannot be linked to an exercise");
        }
        AssetType expected = BlockAssetTypes.expectedFor(BlockType.AUDIO)
                .orElseThrow(() -> new IllegalStateException(
                        "No expected asset type for block type: " + BlockType.AUDIO));
        if (asset.getAssetType() != expected) {
            throw new BusinessException("Media asset type " + asset.getAssetType()
                    + " is incompatible with AUDIO exercise document; expected "
                    + expected + " (media asset id " + asset.getId() + ").");
        }
    }

    // ── Mapping ──────────────────────────────────────────────────────────

    private ExerciseAudioDocumentDto mapDocumentToDto(ExerciseAudioDocumentEntity document) {
        Long deletedBy = document.getDeletedBy();
        String deletedByName;
        if (deletedBy != null) {
            Set<Long> ids = Set.of(deletedBy);
            Map<Long, String> displayNames = userQueryPort.findDisplayNamesByIds(ids);
            deletedByName = displayNames.getOrDefault(deletedBy, null);
        } else {
            deletedByName = null;
        }
        // Русская локализация: если пришел System Administrator, admin или пусто — заменяем на "Системный администратор"
        if (deletedByName == null 
                || "System Administrator".equalsIgnoreCase(deletedByName.trim()) 
                || "admin".equalsIgnoreCase(deletedByName.trim())) {
            deletedByName = "Системный администратор";
        }

        MediaAsset mediaAsset = document.getMediaAsset();
        return new ExerciseAudioDocumentDto(
                document.getId(),
                document.getExercise().getId(),
                mediaAsset != null ? mediaAsset.getId() : null,
                mediaAsset != null ? mediaAsset.getStorageKey() : null,
                document.getEffectiveTitle(),
                document.getSortOrder(),
                document.getBinaryAvailable(),
                document.getIsDeleted(),
                document.getDeletedAt(),
                document.getDeletedBy(),
                deletedByName,
                document.getDeletionReason(),
                document.getDeletionExplanation()
        );
    }
}
