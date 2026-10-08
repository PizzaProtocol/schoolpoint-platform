package ru.ildar.schoolpoint.media.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetRepository;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;

/**
 * Проверка принадлежности asset'ов уроку (RFC: assets scoped by {@code lesson_id}).
 * <p>
 * Блоки IMAGE/FILE/AUDIO/PDF в контенте документа ссылаются на {@code assetId} — storage-key
 * (UUID) файла. При сохранении черновика и публикации все такие ссылки обязаны
 * указывать на asset, загруженный именно в этот урок: чужие и удалённые
 * asset'ы отвергаются бизнес-ошибкой.
 */
@Service
@RequiredArgsConstructor
public class MediaAssetOwnershipGuard {

    private final MediaAssetRepository mediaAssetRepository;

    public void assertOwnedByLesson(Long lessonId, Collection<String> assetKeys) {
        List<String> missing = new ArrayList<>();
        for (String key : assetKeys) {
            if (key == null || key.isBlank()) {
                continue;
            }
            if (!mediaAssetRepository.existsByStorageKeyAndLessonIdAndIsDeletedFalse(key, lessonId)) {
                missing.add(key);
            }
        }
        if (!missing.isEmpty()) {
            throw new BusinessException("Document references assets not owned by lesson "
                    + lessonId + ": " + missing);
        }
    }
}