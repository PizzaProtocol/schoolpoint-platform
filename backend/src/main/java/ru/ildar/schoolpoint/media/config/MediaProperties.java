package ru.ildar.schoolpoint.media.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Конфигурация media-модуля (RFC 2: upload limits, storage path).
 * <p>
 * Лимиты по типам активов: IMAGE ≤ 10 MB, FILE ≤ 50 MB, VIDEO ≤ 100 MB,
 * AUDIO ≤ 50 MB (Phase 2, MVP)
 * (значения по умолчанию переопределяются через environment/config/media.yml).
 */
@ConfigurationProperties(prefix = "schoolpoint.media")
public class MediaProperties {

    private String storagePath = "./data/media";

    private long imageMaxBytes = 10 * 1024 * 1024;

    private long fileMaxBytes = 50 * 1024 * 1024;

    private long videoMaxBytes = 100 * 1024 * 1024;

    private long audioMaxBytes = 50 * 1024 * 1024;

    public long maxBytesFor(ru.ildar.schoolpoint.media.domain.model.AssetType type) {
        return switch (type) {
            case IMAGE -> imageMaxBytes;
            case FILE -> fileMaxBytes;
            case VIDEO -> videoMaxBytes;
            case AUDIO -> audioMaxBytes;
        };
    }

    public String getStoragePath() {
        return storagePath;
    }

    public void setStoragePath(String storagePath) {
        this.storagePath = storagePath;
    }

    public long getImageMaxBytes() {
        return imageMaxBytes;
    }

    public void setImageMaxBytes(long imageMaxBytes) {
        this.imageMaxBytes = imageMaxBytes;
    }

    public long getFileMaxBytes() {
        return fileMaxBytes;
    }

    public void setFileMaxBytes(long fileMaxBytes) {
        this.fileMaxBytes = fileMaxBytes;
    }

    public long getVideoMaxBytes() {
        return videoMaxBytes;
    }

    public void setVideoMaxBytes(long videoMaxBytes) {
        this.videoMaxBytes = videoMaxBytes;
    }

    public long getAudioMaxBytes() {
        return audioMaxBytes;
    }

    public void setAudioMaxBytes(long audioMaxBytes) {
        this.audioMaxBytes = audioMaxBytes;
    }
}