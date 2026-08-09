package ru.ildar.schoolpoint.media.infrastructure.storage;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import ru.ildar.schoolpoint.media.config.MediaProperties;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@DisplayName("LocalFileStorage: filesystem roundtrip и защита от path traversal")
class LocalFileStorageTest {

    @TempDir
    Path tempDir;

    private LocalFileStorage storage;

    @BeforeEach
    void setUp() {
        MediaProperties properties = new MediaProperties();
        properties.setStoragePath(tempDir.toString());
        storage = new LocalFileStorage(properties);
    }

    @Test
    @DisplayName("save → exists → open возвращает те же байты → delete")
    void roundtrip() throws IOException {
        String key = UUID.randomUUID().toString();
        byte[] content = "hello media".getBytes(StandardCharsets.UTF_8);

        storage.save(key, new ByteArrayInputStream(content));

        assertThat(storage.exists(key)).isTrue();
        assertThat(storage.open(key).readAllBytes()).isEqualTo(content);
        assertThat(Files.exists(tempDir.resolve(key))).isTrue();

        storage.delete(key);
        assertThat(storage.exists(key)).isFalse();
    }

    @Test
    @DisplayName("Storage key генерируется как серверный UUID без расширений и путей")
    void serverKeyRoundtrip() throws IOException {
        String key = UUID.randomUUID().toString();
        storage.save(key, new ByteArrayInputStream("x".getBytes()));
        assertThat(storage.open(key)).isNotNull();
    }

    @Test
    @DisplayName("Path traversal отбрасывается: '../../evil' → IllegalArgumentException")
    void rejectsPathTraversal() {
        assertThatThrownBy(() -> storage.save("../../etc/passwd",
                new ByteArrayInputStream("evil".getBytes())))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Unsafe media storage key");

        assertThatThrownBy(() -> storage.open("../secret"))
                .isInstanceOf(IllegalArgumentException.class);

        assertThatThrownBy(() -> storage.delete("../secret"))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    @DisplayName("Пустой/null key отклоняется (guard на resolve)")
    void rejectsBlankKeys() {
        assertThatThrownBy(() -> storage.open(""))
                .isInstanceOf(IllegalArgumentException.class);

        assertThatThrownBy(() -> storage.open(null))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    @DisplayName("Missing file → IOException (не поддельное содержимое)")
    void missingFileThrowsIoException() {
        assertThatThrownBy(() -> storage.open(UUID.randomUUID().toString()))
                .isInstanceOf(IOException.class);
    }

    @Test
    @DisplayName("Запись перезаписывает существующий файл (REPLACE_EXISTING)")
    void overwriteExisting() throws IOException {
        String key = UUID.randomUUID().toString();
        storage.save(key, new ByteArrayInputStream("old".getBytes()));
        storage.save(key, new ByteArrayInputStream("new".getBytes()));
        assertThat(storage.open(key).readAllBytes()).isEqualTo("new".getBytes(StandardCharsets.UTF_8));
    }
}