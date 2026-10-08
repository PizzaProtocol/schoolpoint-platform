package ru.ildar.schoolpoint.media.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.education.application.service.LessonAccessGuard;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.media.domain.model.AssetType;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;

/**
 * Выделенная политика доступа для AUDIO-стриминга (Phase 2).
 * <p>
 * Существующий {@link MediaAssetOwnershipGuard} — lesson-контекстный и
 * проверяет принадлежность через связь актива с уроком; менять его под
 * новый сценарий запрещено (最小-изменение). Вместо этого —最小
 * dedicated-политика только для AUDIO:
 * <ul>
 *   <li>актив обязан существовать и быть неудалённым
 *       ({@code requireAssetByStorageKey} → 404, знание UUID само по себе
 *       ничего не даёт);</li>
 *   <li>актив обязан иметь тип {@code AUDIO} — запрос IMAGE/FILE/VIDEO
 *       через stream-эндпоинт отвергается (403), семантика download
 *       для них не меняется;</li>
 *   <li>доступ проверяется через {@link LessonAccessGuard} по уроку —
 *       владельцу актива (та же object-level проверка, что и у download;
 *       guard не обходится и не ослабляется);</li>
 *   <li>архивный урок — отказ (как у download);</li>
 *   <li>актив без урока-владельца (reusable, {@code lesson_id = NULL})
 *       в Phase 2 отвергается (403, deny-by-default): продюсера таких
 *       аудио ещё нет, а exercise-контекстная авторизация (по образцу
 *       {@code PdfFieldService.requireExerciseVisible}) появится вместе
 *       с exercise-привязками в следующих фазах. Reusable-аудио тем
 *       самым никогда не становится глобально читаемым.</li>
 * </ul>
 */
@Service
@RequiredArgsConstructor
public class AudioStreamAccessPolicy {

    private final MediaAssetQueryService mediaAssetQueryService;
    private final LessonAccessGuard lessonAccessGuard;

    /**
     * Validates the asset is a streamable AUDIO asset and the user may read it.
     *
     * @throws ru.ildar.schoolpoint.common.exception.NotFoundException unknown or deleted storage key
     * @throws AccessDeniedException non-AUDIO asset, lesson-less reusable asset,
     *                               unreadable or archived owning lesson
     */
    @Transactional(readOnly = true)
    public MediaAsset requireStreamableAudio(String storageKey, Long currentUserId) {
        MediaAsset asset = mediaAssetQueryService.requireAssetByStorageKey(storageKey);

        if (asset.getAssetType() != AssetType.AUDIO) {
            throw new AccessDeniedException(
                    "Asset " + storageKey + " is not a streamable audio asset");
        }

        Lesson lesson = asset.getLesson();
        if (lesson == null) {
            throw new AccessDeniedException(
                    "Asset " + storageKey + " has no owning lesson");
        }

        Lesson readable = lessonAccessGuard.requireLessonReadable(
                lesson.getId(), lesson.getTopic().getId(), currentUserId);

        if (readable.isArchived()) {
            throw new AccessDeniedException("Cannot stream audio from archived lesson");
        }

        return asset;
    }
}
