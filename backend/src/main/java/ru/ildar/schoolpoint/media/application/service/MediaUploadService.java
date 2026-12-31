package ru.ildar.schoolpoint.media.application.service;

import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.context.SchoolContext;
import ru.ildar.schoolpoint.education.application.port.out.ExerciseAudioDocumentPersistencePort;
import ru.ildar.schoolpoint.education.application.port.out.ExercisePersistencePort;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.domain.model.audio.ExerciseAudioDocumentEntity;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;
import ru.ildar.schoolpoint.media.application.dto.ImportedLessonAudioDto;
import ru.ildar.schoolpoint.media.application.dto.MediaAssetResponse;
import ru.ildar.schoolpoint.media.config.MediaProperties;
import ru.ildar.schoolpoint.media.domain.model.AssetType;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;
import ru.ildar.schoolpoint.media.domain.policy.EpubStructureValidator;
import ru.ildar.schoolpoint.media.domain.policy.FileTypePolicy;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.StringAuditDetails;
import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetRepository;

import java.io.IOException;
import java.io.InputStream;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.Locale;
import java.util.UUID;

/**
 * Конвейер загрузки медиа-актива урока (RFC 2: upload security chain).
 * <p>
 * Pipeline: auth → permission → size limit → extension allowlist →
 * magic bytes / MIME detection → filename normalization → server-generated
 * UUID storage key → SHA-256 → create MediaAsset.
 */
@Service
public class MediaUploadService {

    private final Audit audit;

    private final EducationLessonRepository lessonRepository;
    private final MediaAssetRepository mediaAssetRepository;
    private final MediaStorage mediaStorage;
    private final MediaProperties mediaProperties;
    private final MediaAssetQueryService mediaAssetQueryService;
    private final ExerciseAudioDocumentPersistencePort exerciseAudioDocumentPort;
    private final ExercisePersistencePort exercisePersistencePort;
    private final SchoolContext schoolContext;

    public MediaUploadService(Audit audit,
                              EducationLessonRepository lessonRepository,
                              MediaAssetRepository mediaAssetRepository,
                              MediaStorage mediaStorage,
                              MediaProperties mediaProperties,
                              MediaAssetQueryService mediaAssetQueryService,
                              ExerciseAudioDocumentPersistencePort exerciseAudioDocumentPort,
                              ExercisePersistencePort exercisePersistencePort,
                              SchoolContext schoolContext) {
        this.audit = audit;
        this.lessonRepository = lessonRepository;
        this.mediaAssetRepository = mediaAssetRepository;
        this.mediaStorage = mediaStorage;
        this.mediaProperties = mediaProperties;
        this.mediaAssetQueryService = mediaAssetQueryService;
        this.exerciseAudioDocumentPort = exerciseAudioDocumentPort;
        this.exercisePersistencePort = exercisePersistencePort;
        this.schoolContext = schoolContext;
    }

    @Transactional
    public MediaAssetResponse upload(Long lessonId, MultipartFile file, Long userId) {
        if (file == null || file.isEmpty()) {
            throw new BusinessException("Uploaded file is empty");
        }

        Lesson lesson = lessonRepository.findByIdAndIsDeletedFalse(lessonId)
                .orElseThrow(() -> new NotFoundException("Lesson not found: " + lessonId));
        lesson.ensureEditable();

        String extension = extensionOf(file.getOriginalFilename());
        AssetType assetType = FileTypePolicy.resolveType(extension);
        enforceSizeLimit(assetType, file.getSize());
        String mime = verifyContent(assetType, extension, file);
        if ("epub".equals(extension)) {
            verifyEpubStructure(file);
        }
        String storageKey = UUID.randomUUID().toString();
        String sha256 = writeAndHash(file, storageKey);

        MediaAsset asset = new MediaAsset(lesson, assetType,
                sanitizeFilename(file.getOriginalFilename()), storageKey,
                mime, file.getSize(), sha256, userId);
        MediaAsset saved = mediaAssetRepository.save(asset);
        audit.record()
                .custom(AuditEventType.MEDIA_ASSET_CREATED,
                        "MEDIA_ASSET", String.valueOf(saved.getId()), saved.getOriginalName(),
                        new StringAuditDetails("{\"originalName\":\"" + saved.getOriginalName() + "\",\"assetType\":\"" + saved.getAssetType() + "\",\"mimeType\":\"" + saved.getMimeType() + "\",\"sizeBytes\":" + saved.getSizeBytes() + "}"))
                .by(userId, null, null, null)
                .commit();
        return mediaAssetQueryService.toResponse(saved);
    }

    @Transactional
    public MediaAsset uploadExercisePdf(MultipartFile file, Long userId) {
        if (file == null || file.isEmpty()) {
            throw new BusinessException("Uploaded file is empty");
        }

        String extension = extensionOf(file.getOriginalFilename());
        if (!"pdf".equals(extension)) {
            throw new BusinessException("Only PDF files are accepted for exercise documents");
        }
        AssetType assetType = FileTypePolicy.resolveType(extension);
        enforceSizeLimit(assetType, file.getSize());
        String mime = verifyContent(assetType, extension, file);
        String storageKey = UUID.randomUUID().toString();
        String sha256 = writeAndHash(file, storageKey);

        MediaAsset asset = new MediaAsset(assetType,
                sanitizeFilename(file.getOriginalFilename()), storageKey,
                mime, file.getSize(), sha256, userId);
        MediaAsset saved = mediaAssetRepository.save(asset);
        audit.record()
                .custom(AuditEventType.MEDIA_ASSET_CREATED,
                        "MEDIA_ASSET", String.valueOf(saved.getId()), saved.getOriginalName(),
                        new StringAuditDetails("{\"originalName\":\"" + saved.getOriginalName() + "\",\"assetType\":\"" + saved.getAssetType() + "\",\"mimeType\":\"" + saved.getMimeType() + "\",\"sizeBytes\":" + saved.getSizeBytes() + "}"))
                .by(userId, null, null, null)
                .commit();
        return saved;
    }

    /**
     * Authoritative result of an exercise image upload (Phase 9 M1).
     * Dimensions are read server-side from the stored bytes and are the
     * single source of truth for {@code image_width}/{@code image_height}.
     */
    public record ExerciseImageUpload(MediaAsset asset, int width, int height) {
    }

    private static final java.util.Set<String> EXERCISE_IMAGE_EXTENSIONS =
            java.util.Set.of("png", "jpg", "jpeg", "webp");

    /**
     * Uploads an image for an interactive-image exercise document.
     * <p>
     * Accepts only PNG/JPEG/WebP (by extension AND magic bytes), enforces the
     * IMAGE size limit, and derives dimensions server-side via
     * {@link ImageDimensionReader} (header-only parse + pixel caps).
     */
    @Transactional
    public ExerciseImageUpload uploadExerciseImage(MultipartFile file, Long userId) {
        if (file == null || file.isEmpty()) {
            throw new BusinessException("Uploaded file is empty");
        }

        String extension = extensionOf(file.getOriginalFilename());
        if (!EXERCISE_IMAGE_EXTENSIONS.contains(extension)) {
            throw new BusinessException(
                    "Only PNG, JPEG and WebP images are accepted for exercise images");
        }
        AssetType assetType = FileTypePolicy.resolveType(extension);
        if (assetType != AssetType.IMAGE) {
            throw new BusinessException("Only image files are accepted for exercise images");
        }
        enforceSizeLimit(assetType, file.getSize());
        String mime = verifyContent(assetType, extension, file);
        byte[] bytes;
        try {
            bytes = file.getBytes();
        } catch (IOException e) {
            throw new BusinessException("Failed to read uploaded image", e);
        }
        ImageDimensionReader.ImageDimensions dims = ImageDimensionReader.readDimensions(bytes);
        String storageKey = UUID.randomUUID().toString();
        String sha256 = writeAndHash(file, storageKey);

        MediaAsset asset = new MediaAsset(assetType,
                sanitizeFilename(file.getOriginalFilename()), storageKey,
                mime, file.getSize(), sha256, userId);
        MediaAsset saved = mediaAssetRepository.save(asset);
        audit.record()
                .custom(AuditEventType.MEDIA_ASSET_CREATED,
                        "MEDIA_ASSET", String.valueOf(saved.getId()), saved.getOriginalName(),
                        new StringAuditDetails("{\"originalName\":\"" + saved.getOriginalName() + "\",\"assetType\":\"" + saved.getAssetType() + "\",\"mimeType\":\"" + saved.getMimeType() + "\",\"sizeBytes\":" + saved.getSizeBytes() + "}"))
                .by(userId, null, null, null)
                .commit();
        return new ExerciseImageUpload(saved, dims.width(), dims.height());
    }

    /**
     * Copies an existing lesson-less AUDIO asset (the caller's own upload or a
     * file referenced by a visible exercise audio document) into the target
     * lesson as a NEW lesson-owned {@link MediaAsset}. No bytes travel from the
     * client — the server reads the source object from {@link MediaStorage} and
     * writes a fresh copy under a new storage key.
     * <p>
     * Lesson-owned assets of OTHER lessons are never importable. Re-picking an
     * asset already owned by the same lesson is idempotent: the existing row is
     * returned (optionally updating its display title) without copying bytes.
     */
    @Transactional
    public ImportedLessonAudioDto importAudioAsset(Long lessonId, String assetStorageKey,
                                                   String title, Long userId) {
        if (assetStorageKey == null || assetStorageKey.isBlank()) {
            throw new BusinessException("assetStorageKey must not be blank");
        }
        String normalizedKey;
        try {
            normalizedKey = UUID.fromString(assetStorageKey.trim()).toString();
        } catch (IllegalArgumentException e) {
            throw new BusinessException("assetStorageKey must be a valid UUID");
        }
        Lesson lesson = lessonRepository.findByIdAndIsDeletedFalse(lessonId)
                .orElseThrow(() -> new NotFoundException("Lesson not found: " + lessonId));
        lesson.ensureEditable();

        String normalizedTitle = normalizeDisplayTitle(title);

        MediaAsset source = mediaAssetQueryService.requireAssetByStorageKeyWithLock(normalizedKey);
        if (source.isDeleted()) {
            throw new NotFoundException("Media asset not found: " + normalizedKey);
        }
        if (source.getAssetType() != AssetType.AUDIO) {
            throw new BusinessException("Only AUDIO assets can be imported into a lesson");
        }

        if (source.getLesson() != null) {
            if (!source.getLesson().getId().equals(lessonId)) {
                throw new AccessDeniedException("Lesson-owned audio of another lesson cannot be imported");
            }
            boolean changed = false;
            if (normalizedTitle != null && !normalizedTitle.equals(source.getDisplayTitle())) {
                source.assignDisplayTitle(normalizedTitle);
                changed = true;
            }
            if (!Boolean.TRUE.equals(source.getLessonAudioAttached())) {
                source.markLessonAudioAttached();
                changed = true;
            }
            if (changed) {
                source = mediaAssetRepository.save(source);
            }
            return mediaAssetQueryService.toImportedLessonAudioDto(source);
        }

        requireLessonImportAvailable(source, userId);

        // Idempotency: if this lesson already owns a copy of the same source
        // file (by source reference or content hash), reuse it instead of
        // creating yet another duplicate lesson-owned row.
        java.util.List<MediaAsset> existingCopies = mediaAssetRepository.findLessonOwnedAudioCopies(
                lessonId, AssetType.AUDIO, source.getStorageKey(), source.getSha256());
        if (!existingCopies.isEmpty()) {
            MediaAsset existing = existingCopies.get(0);
            boolean changed = false;
            if (existing.getSourceStorageKey() == null) {
                existing.markSource(source.getId(), source.getStorageKey());
                changed = true;
            }
            if (normalizedTitle != null && !normalizedTitle.equals(existing.getDisplayTitle())) {
                existing.assignDisplayTitle(normalizedTitle);
                changed = true;
            }
            if (!Boolean.TRUE.equals(existing.getLessonAudioAttached())) {
                existing.markLessonAudioAttached();
                changed = true;
            }
            if (changed) {
                existing = mediaAssetRepository.save(existing);
            }
            return mediaAssetQueryService.toImportedLessonAudioDto(existing);
        }

        String storageKey = UUID.randomUUID().toString();
        String sha256 = copyAndHash(source.getStorageKey(), storageKey);
        MediaAsset copy = new MediaAsset(lesson, AssetType.AUDIO,
                source.getOriginalName(), storageKey,
                source.getMimeType(), source.getSizeBytes(), sha256, userId);
        copy.assignDisplayTitle(normalizedTitle);
        copy.markLessonAudioAttached();
        copy.markSource(source.getId(), source.getStorageKey());
        MediaAsset saved = mediaAssetRepository.save(copy);
        audit.record()
                .custom(AuditEventType.MEDIA_ASSET_ATTACHED,
                        "MEDIA_ASSET", String.valueOf(saved.getId()), saved.getEffectiveTitle(),
                        new StringAuditDetails("{\"linkType\":\"LESSON_AUDIO\",\"targetEntityId\":\"" + lessonId
                                + "\",\"sourceStorageKey\":\"" + source.getStorageKey() + "\"}"))
                .by(userId, null, null, null)
                .commit();
        return mediaAssetQueryService.toImportedLessonAudioDto(saved);
    }

    private String normalizeDisplayTitle(String title) {
        if (title == null || title.isBlank()) {
            return null;
        }
        String normalized = title.trim();
        if (normalized.length() > 255) {
            throw new BusinessException("title must be at most 255 characters");
        }
        return normalized;
    }

    /**
     * Per-user availability guard for lesson-less exercise audio. Mirrors
     * {@code ExerciseAudioService.requireAssetAvailableToUser}: own upload or a
     * reference from an active audio document of an exercise visible to the caller.
     */
    private void requireLessonImportAvailable(MediaAsset source, Long userId) {
        if (source.getCreatedBy() != null && source.getCreatedBy().equals(userId)) {
            return;
        }
        Long schoolId = schoolContext.getCurrent().map(ctx -> ctx.id()).orElse(null);
        for (ExerciseAudioDocumentEntity reference
                : exerciseAudioDocumentPort.findActiveByStorageKey(source.getStorageKey())) {
            Long referencedExerciseId = reference.getExercise().getId();
            if (exercisePersistencePort
                    .findByIdAndSchoolIdVisible(referencedExerciseId, schoolId, userId)
                    .isPresent()) {
                return;
            }
        }
        throw new AccessDeniedException("Media asset is not available to the current user");
    }

    private String copyAndHash(String sourceStorageKey, String newStorageKey) {
        try (InputStream in = mediaStorage.open(sourceStorageKey)) {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            mediaStorage.save(newStorageKey, new DigestInputStream(in, digest));
            return HexFormat.of().formatHex(digest.digest());
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 not available", e);
        } catch (IOException e) {
            throw new BusinessException("Failed to copy audio asset", e);
        }
    }

    /**
     * Uploads an audio file for an Exercise-level audio resource (Phase 6.1).
     * <p>
     * Accepts only the canonical audio extensions (mp3/wav/ogg/m4a/weba, by extension
     * AND magic bytes — see {@link FileTypePolicy}), enforces the AUDIO size limit,
     * and creates a lesson-less {@link MediaAsset} (exercise ownership is tracked by
     * the referencing {@code ExerciseAudioDocument}, never by {@code lesson_id}).
     * The persisted {@code AssetType} is authoritative; client MIME is never trusted.
     */
    @Transactional
    public MediaAsset uploadExerciseAudio(MultipartFile file, Long userId) {
        if (file == null || file.isEmpty()) {
            throw new BusinessException("Uploaded file is empty");
        }

        String extension = extensionOf(file.getOriginalFilename());
        AssetType assetType = FileTypePolicy.resolveType(extension);
        if (assetType != AssetType.AUDIO) {
            throw new BusinessException("Only audio files are accepted for exercise audio");
        }
        enforceSizeLimit(assetType, file.getSize());
        String mime = verifyContent(assetType, extension, file);
        String storageKey = UUID.randomUUID().toString();
        String sha256 = writeAndHash(file, storageKey);

        MediaAsset asset = new MediaAsset(assetType,
                sanitizeFilename(file.getOriginalFilename()), storageKey,
                mime, file.getSize(), sha256, userId);
        MediaAsset saved = mediaAssetRepository.save(asset);
        audit.record()
                .custom(AuditEventType.MEDIA_ASSET_CREATED,
                        "MEDIA_ASSET", String.valueOf(saved.getId()), saved.getOriginalName(),
                        new StringAuditDetails("{\"originalName\":\"" + saved.getOriginalName() + "\",\"assetType\":\"" + saved.getAssetType() + "\",\"mimeType\":\"" + saved.getMimeType() + "\",\"sizeBytes\":" + saved.getSizeBytes() + "}"))
                .by(userId, null, null, null)
                .commit();
        return saved;
    }

    private void enforceSizeLimit(AssetType type, long sizeBytes) {
        long limit = mediaProperties.maxBytesFor(type);
        if (sizeBytes > limit) {
            throw new BusinessException("File size exceeds the limit for " + type + ": "
                    + sizeBytes + " > " + limit + " bytes");
        }
    }

    private String verifyContent(AssetType assetType, String extension, MultipartFile file) {
        try (InputStream in = file.getInputStream()) {
            byte[] head = in.readNBytes(16);
            return FileTypePolicy.verifyMagicBytes(assetType, extension, head);
        } catch (IOException e) {
            throw new BusinessException("Failed to read uploaded file content", e);
        }
    }

    /**
     * Полная структурная проверка EPUB-контейнера (после magic bytes, до
     * записи в storage): ZIP-целостность, OCF-файлы, защита от zip-бомб
     * и небезопасных путей (см. {@link EpubStructureValidator}).
     */
    private void verifyEpubStructure(MultipartFile file) {
        try (InputStream in = file.getInputStream()) {
            EpubStructureValidator.validate(in);
        } catch (IOException e) {
            throw new BusinessException("Failed to read uploaded EPUB content", e);
        }
    }

    private String writeAndHash(MultipartFile file, String storageKey) {
        try (InputStream in = file.getInputStream()) {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            mediaStorage.save(storageKey, new DigestInputStream(in, digest));
            return HexFormat.of().formatHex(digest.digest());
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 not available", e);
        } catch (IOException e) {
            throw new BusinessException("Failed to store uploaded file", e);
        }
    }

    /**
     * Безопасное имя файла: только имя (без путей), нормализованные символы.
     */
    static String sanitizeFilename(String original) {
        if (original == null || original.isBlank()) {
            return "file";
        }
        String name = original.substring(original.lastIndexOf('/') + 1);
        name = name.substring(name.lastIndexOf('\\') + 1);
        name = name.replaceAll("[^\\p{L}\\p{N}._-]", "_").trim();
        return name.length() > 250 ? name.substring(0, 250) : name;
    }

    private static String extensionOf(String filename) {
        if (filename == null) {
            return null;
        }
        int dot = filename.lastIndexOf('.');
        return dot < 0 ? null : filename.substring(dot + 1).toLowerCase(Locale.ROOT);
    }

    /** Обёртка, считающая SHA-256 в процессе записи в storage. */
    private static final class DigestInputStream extends InputStream {
        private final InputStream delegate;
        private final MessageDigest digest;

        private DigestInputStream(InputStream delegate, MessageDigest digest) {
            this.delegate = delegate;
            this.digest = digest;
        }

        @Override
        public int read() throws IOException {
            int b = delegate.read();
            if (b >= 0) {
                digest.update((byte) b);
            }
            return b;
        }

        @Override
        public int read(byte[] buf, int off, int len) throws IOException {
            int read = delegate.read(buf, off, len);
            if (read > 0) {
                digest.update(buf, off, read);
            }
            return read;
        }

        @Override
        public void close() throws IOException {
            delegate.close();
        }
    }
}