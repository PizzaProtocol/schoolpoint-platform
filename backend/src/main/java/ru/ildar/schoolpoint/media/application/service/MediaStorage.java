package ru.ildar.schoolpoint.media.application.service;

import java.io.IOException;
import java.io.InputStream;

/**
 * Абстракция физического хранения медиа-активов (RFC 2: R2).
 * <p>
 * V1-реализация — {@code LocalFileStorage}. Позже, не меняя domain-слой,
 * можно добавить S3/Minio/R2-реализации.
 * <p>
 * {@code storageKey} — server-generated UUID из {@code media_asset.storage_key};
 * реализация обязана защититься от path traversal и не доверять ключу.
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
     */
    void delete(String storageKey);
}