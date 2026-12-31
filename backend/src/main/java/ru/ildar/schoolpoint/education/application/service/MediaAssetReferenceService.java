package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.education.application.port.out.ExerciseAudioDocumentPersistencePort;
import ru.ildar.schoolpoint.education.application.port.out.PdfExerciseDocumentPersistencePort;
import ru.ildar.schoolpoint.education.domain.document.BlockAssetKeys;
import ru.ildar.schoolpoint.education.domain.document.BlockAssetReference;
import ru.ildar.schoolpoint.education.domain.model.LessonDocument;
import ru.ildar.schoolpoint.education.infrastructure.repository.LessonDocumentRepository;
import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetRepository;

import java.util.LinkedHashSet;
import java.util.Set;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;

/**
 * Единая точка обнаружения domain references на MediaAsset (Phase 5.4).
 * <p>
 * Источники (оба считаются удерживающими ссылку независимо от состояния
 * parent-объекта — archived/deleted lesson и exercise восстановимы):
 * <ul>
 *   <li>Lesson: все активные строки {@code lesson_document} (draft +
 *       published snapshots — снапшоты immutable и удерживают ссылки
 *       бессрочно), извлечение каноническим {@link BlockAssetKeys#extractTyped};</li>
 *   <li>Exercise: все активные {@code PdfExerciseDocumentEntity} (документы
 *       с soft-deleted вопросом ссылкой не считаются — та же семантика, что
 *       у продуктовых запросов) и все активные
 *       {@code ExerciseAudioDocumentEntity} (Phase 6.1; soft-deleted аудио
 *       ссылкой не считается).</li>
 * </ul>
 * Lesson-скан пагинирован (главный performance bottleneck — см. аудит 5.3);
 * exercise-стороны — одним batch-запросом по индексированному FK каждая.
 */
@Service
@RequiredArgsConstructor
public class MediaAssetReferenceService {

    private final LessonDocumentRepository lessonDocumentRepository;
    private final PdfExerciseDocumentPersistencePort pdfDocumentPort;
    private final ExerciseAudioDocumentPersistencePort exerciseAudioDocumentPort;
    private final MediaAssetRepository mediaAssetRepository;
    private final ObjectMapper objectMapper;

    /**
     * Полный снимок referenced storage keys (для mark-фазы GC).
     */
    public Set<String> findAllReferencedKeys(int batchSize) {
        Set<String> keys = new LinkedHashSet<>();
        Pageable pageable = PageRequest.of(0, batchSize);
        Page<LessonDocument> page;
        do {
            page = lessonDocumentRepository.findActiveOrdered(pageable);
            for (LessonDocument document : page.getContent()) {
                for (BlockAssetReference reference : BlockAssetKeys.extractTyped(document.getContent())) {
                    keys.add(reference.storageKey());
                }
            }
            pageable = page.nextPageable();
        } while (page.hasNext());
        for (String key : pdfDocumentPort.findActiveReferencedStorageKeys()) {
            if (key != null && !key.isBlank()) {
                keys.add(key);
            }
        }
        for (String key : exerciseAudioDocumentPort.findActiveReferencedStorageKeys()) {
            if (key != null && !key.isBlank()) {
                keys.add(key);
            }
        }
        for (String key : mediaAssetRepository.findLessonAudioAttachedStorageKeys()) {
            if (key != null && !key.isBlank()) {
                keys.add(key);
            }
        }
        return keys;
    }

    /**
     * Свежая точечная перепроверка одного deletion-кандидата в обоих доменах
     * (final reference check перед удалением). Используется только для
     * кандидатов — никогда в цикле по всем assets (иначе N+1).
     */
    public boolean isReferenced(String storageKey) {
        if (pdfDocumentPort.existsActiveReference(storageKey)) {
            return true;
        }
        if (exerciseAudioDocumentPort.existsActiveReference(storageKey)) {
            return true;
        }
        if (mediaAssetRepository.existsLessonAudioAttachedReference(storageKey)) {
            return true;
        }
        return lessonDocumentRepository.existsActiveReference(fragmentFor(storageKey));
    }

    /**
     * JSONB containment-фрагмент для {@code content @> fragment}: совпадает,
     * если массив {@code blocks} содержит элемент с {@code data.assetId}.
     * Ключ server-generated UUID; параметр связанный (bound) — не интерполяция
     * в SQL, поэтому инъекция невозможна по построению.
     */
    public String fragmentFor(String storageKey) {
        try {
            ObjectNode root = objectMapper.createObjectNode();
            ArrayNode blocks = objectMapper.createArrayNode();
            ObjectNode block = objectMapper.createObjectNode();
            ObjectNode data = objectMapper.createObjectNode();
            data.put("assetId", storageKey);
            block.set("data", data);
            blocks.add(block);
            root.set("blocks", blocks);
            return objectMapper.writeValueAsString(root);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Failed to serialize JSONB reference fragment", e);
        }
    }
}
