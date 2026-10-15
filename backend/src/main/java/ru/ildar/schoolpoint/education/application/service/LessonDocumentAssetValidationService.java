package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.education.domain.document.BlockAssetReference;
import ru.ildar.schoolpoint.education.domain.document.BlockAssetTypes;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.media.domain.model.AssetType;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;
import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetRepository;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Проверка media-ссылок LessonDocument: существование + ownership + type (Phase 5.2).
 * <p>
 * Для каждой типизированной ссылки ({@link BlockAssetReference}) гарантирует:
 * <ol>
 *   <li>актив существует и не удалён;</li>
 *   <li>актив принадлежит текущему уроку ({@code lesson_id}, как у
 *       {@code MediaAssetOwnershipGuard} — lesson-less активы отклоняются);</li>
 *   <li>{@code MediaAsset.assetType} соответствует ожидаемому типу блока
 *       ({@link BlockAssetTypes}: IMAGE→IMAGE, FILE→FILE, PDF→FILE, AUDIO→AUDIO).</li>
 * </ol>
 * <p>
 * Вызывается из общего pipeline до persistence, поэтому одинаково защищает
 * save draft и publish. Одна batch-загрузка на документ (ключи дедуплицируются),
 * дальше — in-memory проверки: O(1) DB-запросов относительно числа ссылок.
 * Один asset несколькими совместимыми блоками — допустим; конфликтующие
 * ожидания (IMAGE→X и AUDIO→X при X=IMAGE) отклоняют несовместимую ссылку.
 * <p>
 * Ошибки — {@link BusinessException} (тот же механизм, что ownership guard).
 */
@Service
@RequiredArgsConstructor
public class LessonDocumentAssetValidationService {

    private final MediaAssetRepository mediaAssetRepository;

    public void validateReferences(Long lessonId, List<BlockAssetReference> references) {
        if (references == null || references.isEmpty()) {
            return;
        }
        Set<String> keys = references.stream()
                .map(BlockAssetReference::storageKey)
                .collect(Collectors.toCollection(LinkedHashSet::new));
        Map<String, MediaAsset> assets = mediaAssetRepository.findByStorageKeyInAndIsDeletedFalse(keys)
                .stream()
                .collect(Collectors.toMap(MediaAsset::getStorageKey, Function.identity(), (first, second) -> first));

        for (BlockAssetReference reference : references) {
            MediaAsset asset = assets.get(reference.storageKey());
            if (asset == null) {
                throw new BusinessException(
                        "Document references unknown or deleted media asset: " + reference.storageKey());
            }
            Lesson lesson = asset.getLesson();
            if (lesson == null || !lessonId.equals(lesson.getId())) {
                throw new BusinessException("Document references asset not owned by lesson "
                        + lessonId + ": " + reference.storageKey());
            }
            AssetType expected = BlockAssetTypes.expectedFor(reference.blockType())
                    .orElseThrow(() -> new IllegalStateException(
                            "No expected asset type for block type: " + reference.blockType()));
            if (asset.getAssetType() != expected) {
                throw new BusinessException("Media asset type " + asset.getAssetType()
                        + " is incompatible with " + reference.blockType() + " block; expected " + expected + ".");
            }
        }
    }
}
