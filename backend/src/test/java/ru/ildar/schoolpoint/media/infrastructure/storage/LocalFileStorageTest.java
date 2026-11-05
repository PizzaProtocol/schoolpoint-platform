package ru.ildar.schoolpoint.media.infrastructure.storage;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import ru.ildar.schoolpoint.media.application.service.MediaStorage;
import ru.ildar.schoolpoint.media.application.service.FileDeletionResult;
import ru.ildar.schoolpoint.media.config.MediaProperties;
import ru.ildar.schoolpoint.media.infrastructure.storage.StorageException;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.PosixFilePermissions;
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
    @DisplayName("save → exists → open возвращает те же байты → delete (canonical layout)")
    void roundtrip() throws IOException {
        String key = UUID.randomUUID().toString();
        byte[] content = "hello media".getBytes(StandardCharsets.UTF_8);

        storage.save(key, new ByteArrayInputStream(content));

        assertThat(storage.exists(key)).isTrue();
        assertThat(storage.open(key).readAllBytes()).isEqualTo(content);
        // Canonical layout: <root>/assets/{shard}/{key}; плоский файл не создаётся.
        assertThat(Files.exists(tempDir.resolve(key))).isFalse();
        assertThat(Files.exists(tempDir.resolve("assets/" + key.substring(0, 2) + "/" + key))).isTrue();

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

    @Test
    @DisplayName("Новый UUID пишется в assets/{shard}/{uuid}; shard — первые 2 hex-символа")
    void savesToCanonicalShardedLayout() throws IOException {
        String key = "ab12cd34-ef56-7890-ab12-cd34ef567890";
        byte[] content = "canonical".getBytes(StandardCharsets.UTF_8);

        storage.save(key, new ByteArrayInputStream(content));

        Path canonical = tempDir.resolve("assets/ab/" + key);
        assertThat(Files.exists(canonical)).isTrue();
        assertThat(Files.readAllBytes(canonical)).isEqualTo(content);
        // Legacy flat directory не используется для новых uploads.
        assertThat(Files.exists(tempDir.resolve(key))).isFalse();
    }

    @Test
    @DisplayName("Shard нормализуется в lowercase; parent directories создаются при записи")
    void shardIsLowercasedAndParentsCreated() throws IOException {
        String key = "AB12CD34-EF56-7890-AB12-CD34EF567890";

        storage.save(key, new ByteArrayInputStream("x".getBytes()));

        assertThat(Files.exists(tempDir.resolve("assets/ab/" + key))).isTrue();
        assertThat(storage.open(key).readAllBytes()).isEqualTo("x".getBytes(StandardCharsets.UTF_8));
    }

    @Test
    @DisplayName("Physical filename совпадает с ключом: без extension и path-компонентов")
    void physicalFilenameEqualsKey() throws IOException {
        String key = UUID.randomUUID().toString();

        storage.save(key, new ByteArrayInputStream("x".getBytes()));

        Path file = tempDir.resolve("assets/" + key.substring(0, 2) + "/" + key);
        assertThat(file.getFileName().toString()).isEqualTo(key);
    }

    @Test
    @DisplayName("Legacy flat-файл читается через fallback без миграции")
    void readsLegacyFlatFile() throws IOException {
        String key = UUID.randomUUID().toString();
        byte[] content = "legacy bytes".getBytes(StandardCharsets.UTF_8);
        Files.write(tempDir.resolve(key), content);

        assertThat(storage.exists(key)).isTrue();
        assertThat(storage.open(key).readAllBytes()).isEqualTo(content);
        // Fallback не копирует и не перемещает legacy-файл.
        assertThat(Files.exists(tempDir.resolve(key))).isTrue();
        assertThat(Files.exists(tempDir.resolve("assets/" + key.substring(0, 2) + "/" + key))).isFalse();
    }

    @Test
    @DisplayName("При наличии обоих layout приоритет у нового (canonical)")
    void newLayoutTakesPriorityOverLegacy() throws IOException {
        String key = UUID.randomUUID().toString();
        Files.write(tempDir.resolve(key), "legacy".getBytes(StandardCharsets.UTF_8));
        storage.save(key, new ByteArrayInputStream("canonical".getBytes(StandardCharsets.UTF_8)));

        assertThat(storage.open(key).readAllBytes()).isEqualTo("canonical".getBytes(StandardCharsets.UTF_8));
    }

    @Test
    @DisplayName("delete удаляет файл в обоих layout")
    void deleteRemovesBothLayouts() throws IOException {
        String key = UUID.randomUUID().toString();
        Files.write(tempDir.resolve(key), "legacy".getBytes(StandardCharsets.UTF_8));
        storage.save(key, new ByteArrayInputStream("canonical".getBytes(StandardCharsets.UTF_8)));

        storage.delete(key);

        assertThat(storage.exists(key)).isFalse();
        assertThat(Files.exists(tempDir.resolve(key))).isFalse();
        assertThat(Files.exists(tempDir.resolve("assets/" + key.substring(0, 2) + "/" + key))).isFalse();
    }

    @Test
    @DisplayName("delete legacy-файла работает без canonical-копии")
    void deleteRemovesLegacyOnlyFile() throws IOException {
        String key = UUID.randomUUID().toString();
        Files.write(tempDir.resolve(key), "legacy".getBytes(StandardCharsets.UTF_8));

        storage.delete(key);

        assertThat(storage.exists(key)).isFalse();
    }

    @Test
    @DisplayName("exists для небезопасного ключа отклоняется (guard на resolve)")
    void rejectsUnsafeKeyOnExists() {
        assertThatThrownBy(() -> storage.exists("../secret"))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    @DisplayName("inventory: canonical + legacy ключи распознаются, чужое — unknown")
    void inventoryRecognizesBothLayouts() throws IOException {
        String canonicalKey = "ab12cd34-ef56-7890-ab12-cd34ef567890";
        String legacyKey = UUID.randomUUID().toString();
        storage.save(canonicalKey, new ByteArrayInputStream("canonical".getBytes()));
        Files.write(tempDir.resolve(legacyKey), "legacy".getBytes(StandardCharsets.UTF_8));
        Files.write(tempDir.resolve("notes.txt"), "not media".getBytes(StandardCharsets.UTF_8));

        MediaStorage.StorageInventory inventory = storage.inventory();

        assertThat(inventory.keys()).containsExactlyInAnyOrder(canonicalKey, legacyKey);
        assertThat(inventory.storedKeys().get(canonicalKey)).isNotNull();
        assertThat(inventory.unknownLocations()).containsExactly("notes.txt");
    }

    @Test
    @DisplayName("inventory: файл не в своём шарде и глубокая вложенность — unknown, не удаляются")
    void inventoryTreatsMisplacedFilesAsUnknown() throws IOException {
        String key = "ab12cd34-ef56-7890-ab12-cd34ef567890";
        Path wrongShard = tempDir.resolve("assets/zz");
        Files.createDirectories(wrongShard);
        Files.write(wrongShard.resolve(key), "misplaced".getBytes(StandardCharsets.UTF_8));
        Path deep = tempDir.resolve("assets/ab/nested");
        Files.createDirectories(deep);
        Files.write(deep.resolve(key), "deep".getBytes(StandardCharsets.UTF_8));

        MediaStorage.StorageInventory inventory = storage.inventory();

        assertThat(inventory.keys()).isEmpty();
        assertThat(inventory.unknownLocations()).hasSize(2);
    }

    @Test
    @DisplayName("inventory: директории ключами не являются; отсутствующий root — пустой inventory")
    void inventoryIgnoresDirectoriesAndMissingRoot() throws IOException {
        Files.createDirectories(tempDir.resolve("assets/ab"));

        assertThat(storage.inventory().keys()).isEmpty();

        MediaProperties properties = new MediaProperties();
        properties.setStoragePath(tempDir.resolve("no-such-dir").toString());
        assertThat(new LocalFileStorage(properties).inventory().keys()).isEmpty();
    }

    @Test
    @DisplayName("getPhysicalSize читает реальный размер ненулевого файла (canonical layout)")
    void getPhysicalSizeReadsNonZeroSize() throws IOException {
        String key = UUID.randomUUID().toString();
        byte[] content = "hello media".getBytes();
        storage.save(key, new ByteArrayInputStream(content));

        assertThat(storage.getPhysicalSize(key)).isEqualTo(content.length);
    }

    @Test
    @DisplayName("getPhysicalSize читает размер legacy-файла без миграции")
    void getPhysicalSizeReadsLegacyFile() throws IOException {
        String key = UUID.randomUUID().toString();
        byte[] content = "legacy bytes".getBytes();
        Files.write(tempDir.resolve(key), content);

        assertThat(storage.getPhysicalSize(key)).isEqualTo(content.length);
    }

    @Test
    @DisplayName("getPhysicalSize возвращает 0 для пустого файла (не путать с ошибкой I/O)")
    void getPhysicalSizeReturnsZeroForEmptyFile() throws IOException {
        String key = UUID.randomUUID().toString();
        storage.save(key, new ByteArrayInputStream(new byte[0]));

        assertThat(storage.getPhysicalSize(key)).isZero();
    }

    @Test
    @DisplayName("getPhysicalSize возвращает -1 при отсутствии файла (не 0)")
    void getPhysicalSizeReturnsMinusOneForMissingFile() {
        String key = UUID.randomUUID().toString();
        assertThat(storage.getPhysicalSize(key)).isEqualTo(-1L);
    }

    @Test
    @DisplayName("getPhysicalSize отклоняет небезопасный ключ (path traversal)")
    void getPhysicalSizeRejectsUnsafeKey() {
        assertThatThrownBy(() -> storage.getPhysicalSize("../secret"))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    @DisplayName("getPhysicalSize отклоняет пустой/null ключ")
    void getPhysicalSizeRejectsBlankKeys() {
        assertThatThrownBy(() -> storage.getPhysicalSize(""))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> storage.getPhysicalSize(null))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    @DisplayName("deleteWithVerification возвращает DELETED при удалении файла по каноническому пути")
    void deleteWithVerificationReturnsDeletedForCanonical() throws IOException {
        String key = UUID.randomUUID().toString();
        byte[] content = "hello media".getBytes(StandardCharsets.UTF_8);

        storage.save(key, new ByteArrayInputStream(content));

        var result = storage.deleteWithVerification(key);

        assertThat(result)
                .isEqualTo(FileDeletionResult.DELETED);
        assertThat(storage.exists(key)).isFalse();
    }

    @Test
    @DisplayName("deleteWithVerification возвращает ALREADY_ABSENT при отсутствии файла и имдемпотентен")
    void deleteWithVerificationReturnsAlreadyAbsentAndIsIdempotent() throws IOException {
        String key = UUID.randomUUID().toString();
        Files.createDirectories(tempDir.resolve("assets/" + key.substring(0, 2)));

        var first = storage.deleteWithVerification(key);
        assertThat(first).isEqualTo(FileDeletionResult.ALREADY_ABSENT);

        var second = storage.deleteWithVerification(key);
        assertThat(second).isEqualTo(FileDeletionResult.ALREADY_ABSENT);

        assertThat(storage.exists(key)).isFalse();
    }

    @Test
    @DisplayName("deleteWithVerification удаляет Legacy-только файл и возвращает DELETED")
    void deleteWithVerificationRemovesLegacyOnlyFile() throws IOException {
        String key = UUID.randomUUID().toString();
        byte[] content = "legacy bytes".getBytes(StandardCharsets.UTF_8);
        Files.write(tempDir.resolve(key), content);

        var result = storage.deleteWithVerification(key);

        assertThat(result).isEqualTo(FileDeletionResult.DELETED);
        assertThat(Files.exists(tempDir.resolve(key))).isFalse();
    }

    @Test
    @DisplayName("deleteWithVerification нейтрализует обоимую копию (canonical + legacy) и возвращает DELETED")
    void deleteWithVerificationNeutralizesBothLayouts() throws IOException {
        String key = UUID.randomUUID().toString();
        Files.write(tempDir.resolve(key), "legacy".getBytes(StandardCharsets.UTF_8));
        storage.save(key, new ByteArrayInputStream("canonical".getBytes(StandardCharsets.UTF_8)));

        var result = storage.deleteWithVerification(key);

        assertThat(result).isEqualTo(FileDeletionResult.DELETED);
        assertThat(storage.exists(key)).isFalse();
        assertThat(Files.exists(tempDir.resolve(key))).isFalse();
        assertThat(Files.exists(tempDir.resolve("assets/" + key.substring(0, 2) + "/" + key))).isFalse();
    }

    @Test
    @DisplayName("deleteWithVerification пост-условие проверки не оставляет文件 на диске при успешном удалении")
    void deleteWithVerificationVerifiesPostConditionAfterSuccess() throws IOException {
        String key = UUID.randomUUID().toString();
        storage.save(key, new ByteArrayInputStream("post".getBytes(StandardCharsets.UTF_8)));

        storage.deleteWithVerification(key);

        assertThat(Files.exists(tempDir.resolve("assets/" + key.substring(0, 2) + "/" + key))).isFalse();
        assertThat(Files.exists(tempDir.resolve(key))).isFalse();
    }
}