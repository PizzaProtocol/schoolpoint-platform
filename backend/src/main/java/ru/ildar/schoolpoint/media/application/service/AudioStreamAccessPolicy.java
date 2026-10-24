package ru.ildar.schoolpoint.media.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.context.SchoolContext;
import ru.ildar.schoolpoint.education.application.port.out.ExerciseAudioDocumentPersistencePort;
import ru.ildar.schoolpoint.education.application.port.out.ExercisePersistencePort;
import ru.ildar.schoolpoint.education.application.service.LessonAccessGuard;
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.domain.model.audio.ExerciseAudioDocumentEntity;
import ru.ildar.schoolpoint.media.domain.model.AssetType;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;

import java.util.List;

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
 *   <li>актив без урока-владельца (reusable, {@code lesson_id = NULL}):
 *       lesson-контекст по-прежнему отвергается, но Phase 6.1 добавляет
 *       exercise-ветку — актив разрешается, если на него ссылается хотя бы
 *       один активный {@code ExerciseAudioDocument}, чей Exercise видим
 *       текущему пользователю (та же visibility-семантика, что и у
 *       exercise-чтения: {@code ExercisePersistencePort.findByIdAndSchoolIdVisible}).
 *       Актив без lesson И без активного exercise-аудио остаётся отвергнутым
 *       (403, deny-by-default); удалённый аудио-документ ссылкой не считается;</li>
 * </ul>
 */
@Service
@RequiredArgsConstructor
public class AudioStreamAccessPolicy {

    private final MediaAssetQueryService mediaAssetQueryService;
    private final LessonAccessGuard lessonAccessGuard;
    private final ExerciseAudioDocumentPersistencePort exerciseAudioDocumentPort;
    private final ExercisePersistencePort exercisePersistencePort;
    private final SchoolContext schoolContext;

    /**
     * Validates the asset is a streamable AUDIO asset and the user may read it.
     *
     * @throws ru.ildar.schoolpoint.common.exception.NotFoundException unknown or deleted storage key
     * @throws AccessDeniedException non-AUDIO asset, unreadable or archived owning lesson,
     *                               or lesson-less asset without an active visible Exercise audio reference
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
            return requireStreamableExerciseAudio(asset, storageKey, currentUserId);
        }

        Lesson readable = lessonAccessGuard.requireLessonReadable(
                lesson.getId(), lesson.getTopic().getId(), currentUserId);

        if (readable.isArchived()) {
            throw new AccessDeniedException("Cannot stream audio from archived lesson");
        }

        return asset;
    }

    /**
     * Exercise branch for lesson-less AUDIO assets (Phase 6.1).
     * <p>
     * The asset is streamable iff at least one ACTIVE audio document references it
     * AND its owning exercise is visible to the user. Soft-deleted audio documents
     * never authorize; assets referenced only by deleted documents stay denied.
     */
    private MediaAsset requireStreamableExerciseAudio(MediaAsset asset, String storageKey, Long currentUserId) {
        List<ExerciseAudioDocumentEntity> references =
                exerciseAudioDocumentPort.findActiveByStorageKey(storageKey);
        Long schoolId = schoolContext.getCurrent()
                .map(ctx -> ctx.id())
                .orElse(null);
        for (ExerciseAudioDocumentEntity reference : references) {
            Long exerciseId = reference.getExercise().getId();
            Exercise visible = exercisePersistencePort
                    .findByIdAndSchoolIdVisible(exerciseId, schoolId, currentUserId)
                    .orElse(null);
            if (visible != null) {
                return asset;
            }
        }
        throw new AccessDeniedException(
                "Asset " + storageKey + " has no accessible exercise audio reference");
    }
}
