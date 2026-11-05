package ru.ildar.schoolpoint.media.application.service;

import java.io.IOException;
import java.io.InputStream;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Абстракция физического хранения медиа-активов (RFC 2: R2).
 * <p>
 * V1-реализация — {@code LocalFileStorage}. Позже, не меняя domain-слой,
 * можно добавить S3/Minio/R2-реализации.
 * <p>
 * {@code storageKey} — server-generated UUID из {@code media_asset.storage_key};
 * реализация обязана защититься от path traversal и не доверять ключу.
 * <p>
 * Physical layout (поддиректории, шардирование, legacy-форматы) — внутренняя
 * ответственность реализации: вызывающий код работает только с непрозрачным
 * {@code storageKey} и не должен знать о filesystem path, userId, lessonId,
 * exerciseId или assetType внутри хранилища.
 */
public interface MediaStorage {

    /**
     * Сохраняет содержимое потока по ключу.
     *
     * @throws IOException            при ошибке ввода-вывода
     * @throws IllegalArgumentException при небезопасном ключе
     */
    void save(String storageKey, InputStream content) throws IOException;

    /**
     * Открывает содержимое по ключу (для чтения/скачивания).
     *
     * @return поток содержимого; поток закрывается вызывающей стороной
     * @throws IOException            при ошибке ввода-вывода
     */
    InputStream open(String storageKey) throws IOException;

    /**
     * Существует ли объект по ключу.
     */
    boolean exists(String storageKey);

    /**
     * Удаляет объект по ключу (безопасно: отсутствующий объект — no-op).
     * @deprecated используйте {@link #deleteWithVerification(String)} для гарантии результата
     */
    @Deprecated
    void delete(String storageKey);

    /**
     * Удаляет объект по ключу с гарантией подтверждения.
     *
     * @return DELETED если файл существовал и удалён, ALREADY_ABSENT если файла не было
     * @throws StorageException если файл всё ещё присутствует после попытки удаления или произошла ошибка ввода-вывода
     * @throws IllegalArgumentException при небезопасном ключе (path traversal)
     */
    FileDeletionResult deleteWithVerification(String storageKey);

    /**
     * Снимок физического хранилища (Phase 5.4, GC physical-orphan detection).
     * <p>
     * Возвращает только распознанные storage keys (canonical + legacy layout)
     * с временем последнего изменения файла; всё остальное попадает в
     * {@code unknownLocations} и никогда не удаляется автоматически.
     */
    StorageInventory inventory();

    /**
     * Результат {@link #inventory()}: распознанные ключи (ключ → last-modified
     * файла; last-modified используется GC как возраст physical-orphan) и
     * относительные пути нераспознанных файлов (только для отчёта).
     */
    record StorageInventory(Map<String, Instant> storedKeys, List<String> unknownLocations) {

        public StorageInventory {
            storedKeys = storedKeys == null ? Map.of() : Map.copyOf(storedKeys);
            unknownLocations = unknownLocations == null ? List.of() : List.copyOf(unknownLocations);
        }

        public Set<String> keys() {
            return storedKeys.keySet();
        }
    }

    /**
     * Читает физический размер файла (в байтах) по storage key.
     * <p>
     * Используется административной инвентаризацией для сопоставления
     * физического размера с метаданными в {@code media_asset.size_bytes}.
     * Возвращает {@code -1} при ошибке ввода-вывода (не {@code 0}): нулевой
     * размер — легальный случай пустого файла, ошибка I/O — это несостоявшийся
     * доступ к диску, и эти два состояния должны отличаться.
     *
     * @throws IllegalArgumentException при небезопасном ключе
     */
    long getPhysicalSize(String storageKey);

}