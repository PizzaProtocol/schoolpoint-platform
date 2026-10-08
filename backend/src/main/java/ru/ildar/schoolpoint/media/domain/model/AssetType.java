package ru.ildar.schoolpoint.media.domain.model;

/**
 * Тип медиа-актива (RFC: LESSON_DOCUMENT_RFC R2).
 * <p>
 * AUDIO —Reusable media (Phase 2): хранится как обычный {@code MediaAsset}
 * через общий {@code MediaStorage}; отдельного AudioStorage нет.
 * Тип определяется сервером (extension allowlist + magic bytes),
 * а не запросом клиента.
 */
public enum AssetType {

    IMAGE,
    FILE,
    VIDEO,
    AUDIO
}