package ru.ildar.schoolpoint.media.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;

import java.io.IOException;
import java.io.InputStream;

/**
 * Скачивание медиа-актива (private download, RFC 2).
 * <p>
 * Авторизация: permission {@code LESSON_VIEW} (controller) + доступ к
 * {@code lesson_id} актива; {@code created_by} — только метаданные.
 */
@Service
@RequiredArgsConstructor
public class MediaDownloadService {

    private final MediaAssetQueryService mediaAssetQueryService;
    private final MediaStorage mediaStorage;

    /**
     * Открывает содержимое актива.
     *
     * @throws NotFoundException актив не найден или файл отсутствует в storage
     */
    @Transactional(readOnly = true)
    public InputStream open(Long assetId) {
        MediaAsset asset = mediaAssetQueryService.requireAsset(assetId);
        try {
            return mediaStorage.open(asset.getStorageKey());
        } catch (IOException e) {
            throw new NotFoundException("Stored file not found for asset: " + assetId);
        }
    }

    public MediaAsset requireAsset(Long assetId) {
        return mediaAssetQueryService.requireAsset(assetId);
    }
}