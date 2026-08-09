package ru.ildar.schoolpoint.education.application.service;

import com.fasterxml.jackson.databind.JsonNode;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.education.domain.document.BlockRegistry;
import ru.ildar.schoolpoint.education.domain.document.BlockType;
import ru.ildar.schoolpoint.education.domain.document.DocumentSchemaValidator;

/**
 * Структурная валидация SchoolPoint Document AST при сохранении (RFC раздел 5).
 * <p>
 * Двухуровневая проверка:
 * <ol>
 *   <li>JSON Schema всего документа: schemaVersion, blocks (обязательный массив,
 *       лимиты и unknown-поля) — {@link DocumentSchemaValidator};</li>
 *   <li>каждый блок: реестр {@link BlockRegistry} (id, тип, версия схемы, enabled,
 *       data-object, Java-валидатор) + JSON Schema data конкретного блока.</li>
 * </ol>
 * Бизнес-валидация публикации (meaningful content) — отдельно, на publish.
 */
@Service
@RequiredArgsConstructor
public class LessonDocumentValidationService {

    /**
     * Полная структурная проверка документа (для save и publish).
     * Контент не мутируется, валидация — только для чтения.
     */
    public void validateContent(JsonNode content) {
        DocumentSchemaValidator.validateDocument(content);
        validateBlockSchema(content);
    }

    private void validateBlockSchema(JsonNode document) {
        JsonNode blocks = document.get("blocks");
        for (JsonNode block : blocks) {
            BlockRegistry.validateBlock(block);
            BlockType type = BlockRegistry.lookupType(block.path("type").asText());
            DocumentSchemaValidator.validateBlockData(type, block.path("data"));
        }
    }
}