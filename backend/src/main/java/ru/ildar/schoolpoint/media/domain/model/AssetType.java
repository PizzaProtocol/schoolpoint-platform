package ru.ildar.schoolpoint.media.domain.model;

/**
 * Тип медиа-актива (RFC: LESSON_DOCUMENT_RFC R2).
 * <p>
 * AUDIO в V1 не поддерживается. Тип определяется сервером
 * (extension allowlist + magic bytes), а не запросом клиента.
 */
public enum AssetType {

    IMAGE,
    FILE,
    VIDEO
}