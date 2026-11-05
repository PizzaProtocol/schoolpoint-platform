package ru.ildar.schoolpoint.media.infrastructure.storage;

import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.media.application.service.MediaStorage;
import ru.ildar.schoolpoint.media.config.MediaProperties;
import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetRepository;

import jakarta.annotation.PostConstruct;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.attribute.BasicFileAttributes;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Stream;

/**
 * V1-реализация {@link MediaStorage} на filesystem (RFC 2: R2).
 * <p>
 * Canonical layout (Phase 5.1, domain-independent):
 * {@code <root>/assets/{shard}/{storageKey}}, где shard — первые 2 символа
 * ключа (для UUID — hex, lowercase). Путь не содержит userId/lessonId/
 * exerciseId/assetType и расширений: physical layout не кодирует доменное
 * владение и авторизацию.
 * <p>
 * Legacy-файлы плоского формата ({@code <root>/{storageKey}}) не мигрируются
 * автоматически; чтение поддерживает их через fallback (сначала canonical
 * path, затем legacy). Новые uploads пишутся только в canonical layout.
 * <p>
 * Path traversal исключается проверкой нормализованного пути внутри корня
 * хранилища — для обоих layout.
 */
@Slf4j
@Component
public class LocalFileStorage implements MediaStorage {

    private final Path root;
    private final MediaAssetRepository mediaAssetRepository;

    /**
     * Canonical subdirectory for physical media objects. Domain context
     * (user/lesson/exercise) and asset type are intentionally NOT part
     * of the physical path (see class javadoc).
     */
    private static final String ASSETS_DIRECTORY = "assets";

    @org.springframework.beans.factory.annotation.Autowired
    public LocalFileStorage(MediaProperties mediaProperties,
                            MediaAssetRepository mediaAssetRepository) {
        this.root = Path.of(mediaProperties.getStoragePath()).toAbsolutePath().normalize();
        this.mediaAssetRepository = mediaAssetRepository;
    }

    public LocalFileStorage(MediaProperties mediaProperties) {
        this.root = Path.of(mediaProperties.getStoragePath()).toAbsolutePath().normalize();
        this.mediaAssetRepository = null;
    }

    // Обратная совместимость для старых вызовов / тестов / сервисов с 1 аргументом (репозиторий)
    public LocalFileStorage(MediaAssetRepository mediaAssetRepository) {
        this.root = Path.of("data/media/assets").toAbsolutePath().normalize();
        this.mediaAssetRepository = mediaAssetRepository;
    }

    @PostConstruct
    public void init() throws IOException {
        Files.createDirectories(root);
        log.info("MediaStorage initialized at: {}", root);
    }

    @Override
    public void save(String storageKey, InputStream content) throws IOException {
        Path target = resolveNew(storageKey);
        Files.createDirectories(target.getParent());
        try (InputStream in = content) {
            Files.copy(in, target, StandardCopyOption.REPLACE_EXISTING);
        }
    }

    @Override
    public InputStream open(String storageKey) throws IOException {
        Path target = resolveNew(storageKey);
        if (Files.exists(target)) {
            return Files.newInputStream(target);
        }
        return Files.newInputStream(resolveLegacy(storageKey));
    }

    @Override
    public boolean exists(String storageKey) {
        return Files.exists(resolveNew(storageKey)) || Files.exists(resolveLegacy(storageKey));
    }

    @Override
    public long getPhysicalSize(String storageKey) {
        requireKey(storageKey);
        try {
            Path target = resolveNew(storageKey);
            if (!Files.exists(target)) {
                target = resolveLegacy(storageKey);
            }
            return Files.size(target);
        } catch (IOException e) {
            log.error("Failed to read physical file size for key={}", storageKey, e);
            return -1L; // не 0: ошибка ввода-вывода отличается от пустого файла
        }
    }

    @Override
    @Deprecated
    public void delete(String storageKey) {
        deleteWithVerification(storageKey);
    }

    @Override
    public ru.ildar.schoolpoint.media.application.service.FileDeletionResult deleteWithVerification(String storageKey) {
        Path newPath = resolveNew(storageKey);
        Path legacyPath = resolveLegacy(storageKey);

        boolean existedNew = Files.exists(newPath);
        boolean existedLegacy = Files.exists(legacyPath);
        boolean existedBefore = existedNew || existedLegacy;

        try {
            if (existedNew) {
                Files.deleteIfExists(newPath);
            }
            if (existedLegacy) {
                Files.deleteIfExists(legacyPath);
            }
        } catch (IOException e) {
            throw new StorageException("Failed to delete media file: key=" + storageKey, e);
        }

        // Post-condition verification: file must not remain
        if (Files.exists(newPath)) {
            throw new StorageException("File still exists after deletion attempt: " + newPath);
        }
        if (Files.exists(legacyPath)) {
            throw new StorageException("File still exists after deletion attempt: " + legacyPath);
        }

        if (!existedBefore) {
            return ru.ildar.schoolpoint.media.application.service.FileDeletionResult.ALREADY_ABSENT;
        }
        return ru.ildar.schoolpoint.media.application.service.FileDeletionResult.DELETED;
    }

    @Override
    public StorageInventory inventory() {
        // --- Existential & access checks (NO realPath before these pass) ---
        boolean directoryExists = Files.exists(root);
        boolean isDirectory = Files.isDirectory(root);
        boolean isReadable = directoryExists && isDirectory && Files.isReadable(root);

        log.info("Starting media storage inventory");
        log.info("Config storage path: {}", root);
        log.info("Absolute path: {}", root.toAbsolutePath().normalize());
        log.info("Directory exists: {}", directoryExists);
        log.info("Is directory: {}", isDirectory);
        log.info("Is readable: {}", isReadable);

        if (!directoryExists || !isDirectory || !isReadable) {
            log.warn("Storage directory unavailable (exists={}, isDir={}, readable={}): {}. Returning empty inventory.",
                    directoryExists, isDirectory, isReadable, root);
            return new StorageInventory(Map.of(), List.of());
        }

        // --- Safe toRealPath after checks pass ---
        Path realRootPath;
        try {
            realRootPath = root.toRealPath();
        } catch (IOException e) {
            log.warn("Failed to resolve real path for storage directory: {}. Returning empty inventory.", root, e);
            return new StorageInventory(Map.of(), List.of());
        }
        log.info("Real path: {}", realRootPath);

        // --- Load DB storage_keys batch (no N+1) ---
        List<String> dbKeys = null;
        if (mediaAssetRepository == null) {
            log.warn("mediaAssetRepository is null — inventory will not match physical files against DB records");
            dbKeys = List.of();
        } else {
            try {
                dbKeys = mediaAssetRepository.findAllStorageKeys();
            } catch (RuntimeException e) {
                log.error("Failed to batch-load storage keys from database", e);
                dbKeys = List.of();  // graceful degradation: proceed with empty set
            }
        }
        Set<String> dbKeySet = new java.util.LinkedHashSet<>();
        for (String key : dbKeys) {
            if (key != null && !key.isBlank()) {
                dbKeySet.add(key);
            } else {
                log.warn("Anomaly: DB record with null or blank storage_key detected; logged for diagnostic.");
            }
        }

        // --- Detect duplicate keys in DB (count occurrences) ---
        Map<String, Integer> keyOccurrenceCount = new java.util.HashMap<>();
        for (String key : dbKeys) {
            if (key != null && !key.isBlank()) {
                keyOccurrenceCount.merge(key, 1, Integer::sum);
            }
        }
        Map<String, String> duplicateKeyReport = new java.util.LinkedHashMap<>();
        for (Map.Entry<String, Integer> entry : keyOccurrenceCount.entrySet()) {
            if (entry.getValue() > 1) {
                duplicateKeyReport.put(entry.getKey(), String.valueOf(entry.getValue()));
                log.warn("Anomaly: duplicate storage_key found in DB {}x (key={})",
                        entry.getValue(), entry.getKey());
            }
        }

        // --- Walk filesystem safely: no symlink following, toRealPath verification, separator normalization ---
        Map<String, Instant> storedKeys = new LinkedHashMap<>();
        List<String> unknownLocations = new ArrayList<>();
        List<String> orphanedFiles = new ArrayList<>();   // disk present, no DB record
        List<String> missingRecords = new ArrayList<>(); // DB present, file absent
        List<String> outsideRootFiles = new ArrayList<>(); // security violation: resolved outside root

        try (Stream<Path> walk = Files.walk(realRootPath)) {
            walk.filter(p -> !Files.isDirectory(p))                              // skip directories only
                    .filter(this::notSymlink)                                    // protection A: reject symlinks
                    .forEach(rawPath -> {                                         // B: per-file toRealPath + startsWith guard
                        Path realFilePath;
                        try {
                            realFilePath = rawPath.toRealPath();
                        } catch (IOException e) {
                            log.error("Failed to resolve real path for file at: {}", rawPath, e);
                            return;  // treat as unknown — but don't pollute storedKeys
                        }
                        if (!realFilePath.startsWith(realRootPath)) {           // protection C: path-traversal guard
                            log.error("Safety violation: file resolved outside root: {}", realFilePath);
                            outsideRootFiles.add(rawPath.toString().replace('\\', '/'));
                            return;
                        }
                        Path relPath = realRootPath.relativize(realFilePath);
                        String relative = relPath.toString().replace('\\', '/');
                        String fileName = realFilePath.getFileName() != null
                                ? realFilePath.getFileName().toString() : "";
                        if (isUuidKey(fileName)
                                && (relPath.getNameCount() == 1
                                    || (relPath.getNameCount() == 3
                                        && ASSETS_DIRECTORY.equals(relPath.getName(0).toString())
                                        && relPath.getName(1).toString().equalsIgnoreCase(shardOf(fileName))))) {
                            storedKeys.putIfAbsent(fileName, modifiedAt(realFilePath));
                            if (!dbKeySet.contains(fileName)) {
                                orphanedFiles.add(fileName);
                            }
                        } else {
                            unknownLocations.add(relative);
                        }
                    });
        } catch (IOException | java.io.UncheckedIOException e) {
            log.error("Failed to inventory media storage at: {}", realRootPath, e);
            throw new RuntimeException("Failed to inventory media storage", e);
        }

        // --- Categorise: missing = DB key present, physical absent ---
        for (String key : dbKeySet) {
            if (!storedKeys.containsKey(key)) {
                missingRecords.add(key);
            }
        }

        log.info("Inventory complete");
        log.info("Discovered physical files on disk: {}", storedKeys.size());
        log.info("Physical files with no matching DB record (orphaned): {}", orphanedFiles.size());
        log.info("DB records without physical file (missing): {}", missingRecords.size());
        log.info("DB duplicate keys detected: {} (total={}", duplicateKeyReport.size(),
                String.join(", ", duplicateKeyReport.values()));
        log.info("Security violations / files outside root: {}", outsideRootFiles.size());

        return new StorageInventory(storedKeys, unknownLocations);
    }

    /** Reject symbolic links during walk to prevent indirection escape. */
    private boolean notSymlink(Path p) {
        try {
            return !Files.isSymbolicLink(p);
        } catch (SecurityException e) {
            return false;
        }
    }

    /**
     * Распознаёт файл как storage key строго двух форм, остальное — unknown:
     * <ul>
     *   <li>legacy: {@code <root>/<uuid>};</li>
     *   <li>canonical: {@code <root>/assets/{shard}/{uuid}}, где shard совпадает
     *       с первыми 2 символами имени (файл не в своём шарде считается
     *       unknown — его никогда не удаляет {@link #delete(String)}, поэтому
     *       распознавать его как ключ было бы небезопасно).</li>
     * </ul>
     * Директории игнорируются (ключами не являются).
     */
    private static void classify(Path root, Path path, Map<String, Instant> storedKeys,
                                 List<String> unknownLocations) {
        Path relative = root.relativize(path);
        String fileName = path.getFileName() != null ? path.getFileName().toString() : "";
        if (isUuidKey(fileName)
                && (relative.getNameCount() == 1
                    || (relative.getNameCount() == 3
                        && ASSETS_DIRECTORY.equals(relative.getName(0).toString())
                        && relative.getName(1).toString().equalsIgnoreCase(shardOf(fileName))))) {
            storedKeys.putIfAbsent(fileName, modifiedAt(path));
        } else {
            unknownLocations.add(relative.toString());
        }
        // putIfAbsent: дубликат ключа в обоих layout — один physical orphan-кандидат.
    }

    private static Instant modifiedAt(Path path) {
        try {
            BasicFileAttributes attributes = Files.readAttributes(path, BasicFileAttributes.class);
            return attributes.lastModifiedTime().toInstant();
        } catch (IOException e) {
            // Консервативно: нечитаемый mtime считается свежим — такой файл
            // никогда не станет кандидатом на удаление по возрасту.
            return Instant.now();
        }
    }

    private static boolean isUuidKey(String value) {
        try {
            UUID.fromString(value);
            return true;
        } catch (IllegalArgumentException e) {
            return false;
        }
    }

    /**
     * Canonical path: {@code <root>/assets/{shard}/{storageKey}}.
     * Единственный path для новых uploads.
     */
    private Path resolveNew(String storageKey) {
        requireKey(storageKey);
        Path resolved = root.resolve(ASSETS_DIRECTORY)
                .resolve(shardOf(storageKey))
                .resolve(storageKey)
                .normalize();
        if (!resolved.startsWith(root)) {
            throw new IllegalArgumentException("Unsafe media storage key: " + storageKey);
        }
        return resolved;
    }

    /**
     * Shard — первые 2 символа ключа (для серверных UUID — hex, lowercase).
     * Детерминированно вычисляется из ключа, без обращений к БД и сканирования
     * директорий. Некорректные (не-UUID) ключи маппятся детерминированно, но
     * итоговая безопасность всё равно обеспечивается проверкой в
     * {@link #resolveNew(String)}.
     */
    private static String shardOf(String storageKey) {
        String head = storageKey.length() >= 2 ? storageKey.substring(0, 2) : storageKey;
        return head.toLowerCase(Locale.ROOT);
    }

    private static void requireKey(String storageKey) {
        if (storageKey == null || storageKey.isBlank()) {
            throw new IllegalArgumentException("Unsafe media storage key: " + storageKey);
        }
    }

    /**
     * Legacy path: {@code <root>/{storageKey}} (плоский формат до Phase 5.1).
     * Только для backward-compatible чтения существующих файлов; новые uploads
     * сюда не пишутся, автоматической миграции нет.
     */
    private Path resolveLegacy(String storageKey) {
        Path normalized = storageKey == null || storageKey.isBlank()
                ? null
                : root.resolve(storageKey).normalize();
        if (normalized == null || !normalized.startsWith(root)) {
            throw new IllegalArgumentException("Unsafe media storage key: " + storageKey);
        }
        return normalized;
    }
}