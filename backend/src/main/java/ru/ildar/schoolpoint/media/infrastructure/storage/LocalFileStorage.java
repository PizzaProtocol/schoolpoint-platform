package ru.ildar.schoolpoint.media.infrastructure.storage;

import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.media.application.service.MediaStorage;
import ru.ildar.schoolpoint.media.config.MediaProperties;

import jakarta.annotation.PostConstruct;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;

/**
 * V1-реализация {@link MediaStorage} на filesystem (RFC 2: R2).
 * <p>
 * Файлы хранятся в {@code MEDIA_STORAGE_PATH}; storage_key — server UUID
 * (без расширений и path-компонентов). Path traversal исключается
 * проверкой нормализованного пути внутри корня хранилища.
 */
@Slf4j
@Component
public class LocalFileStorage implements MediaStorage {

    private final Path root;

    public LocalFileStorage(MediaProperties mediaProperties) {
        this.root = Path.of(mediaProperties.getStoragePath()).toAbsolutePath().normalize();
    }

    @PostConstruct
    public void init() throws IOException {
        Files.createDirectories(root);
        log.info("MediaStorage initialized at: {}", root);
    }

    @Override
    public void save(String storageKey, InputStream content) throws IOException {
        Path target = resolve(storageKey);
        Files.createDirectories(target.getParent());
        try (InputStream in = content) {
            Files.copy(in, target, StandardCopyOption.REPLACE_EXISTING);
        }
    }

    @Override
    public InputStream open(String storageKey) throws IOException {
        Path target = resolve(storageKey);
        return Files.newInputStream(target);
    }

    @Override
    public boolean exists(String storageKey) {
        return Files.exists(resolve(storageKey));
    }

    @Override
    public void delete(String storageKey) {
        try {
            Files.deleteIfExists(resolve(storageKey));
        } catch (IOException e) {
            log.warn("Failed to delete media file: key={}", storageKey, e);
        }
    }

    private Path resolve(String storageKey) {
        Path normalized = storageKey == null || storageKey.isBlank()
                ? null
                : root.resolve(storageKey).normalize();
        if (normalized == null || !normalized.startsWith(root)) {
            throw new IllegalArgumentException("Unsafe media storage key: " + storageKey);
        }
        return normalized;
    }
}