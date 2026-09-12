package ru.ildar.schoolpoint.assessment.application.validation;

import java.util.HashSet;
import java.util.Set;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputContentElement;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputDefinition;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputQuestionContent;
import ru.ildar.schoolpoint.common.exception.BusinessException;

/**
 * Валидатор структуры и бизнес-правил FILL_GAPS-документа.
 *
 * <p>Делегирует generic-валидацию {@link InputContentValidator} и дополняет
 * её FILL_GAPS-специфичными правилами:
 * <ul>
 *   <li>Документ должен содержать хотя бы один элемент TEXT в content (non-draft).</li>
 *   <li>Каждый INPUT-элемент в content должен иметь определение в inputs[].</li>
 *   <li>Нет孤儿 definitions (определение без ссылки в content).</li>
 *   <li>Идентификаторы уникальны.</li>
 * </ul>
 *
 * <p>Ограничение «один FILL_GAPS на Exercise» проверяется на уровне сервиса,
 * а не在此 валидаторе.
 */
@Component
public class FillGapsDocumentValidator {

    private final InputContentValidator inputContentValidator;

    public FillGapsDocumentValidator(InputContentValidator inputContentValidator) {
        this.inputContentValidator = inputContentValidator;
    }

    /**
     * Validate a Fill Gaps document.
     *
     * @param document the InputQuestionContent representing the Fill Gaps document
     * @param isDraft  if true, allows empty content for progressive editing
     */
    public void validate(InputQuestionContent document, boolean isDraft) {
        if (document == null) {
            throw new BusinessException("FILL_GAPS document must not be null");
        }
        if (document.content() == null) {
            throw new BusinessException("FILL_GAPS document content must not be null");
        }
        if (document.inputs() == null) {
            throw new BusinessException("FILL_GAPS document inputs must not be null");
        }

        // Delegate to generic input content validation
        inputContentValidator.validate(document, isDraft);

        // Fill Gaps-specific rules (only in non-draft mode)
        if (!isDraft) {
            // Must have at least one INPUT element in content
            boolean hasInput = document.content().stream()
                    .anyMatch(e -> "INPUT".equals(e.type()));
            if (!hasInput) {
                throw new BusinessException(
                        "FILL_GAPS document must have at least one input placeholder");
            }

            // Must have at least one TEXT or MATH element (document text, not just inputs)
            boolean hasTextOrMath = document.content().stream()
                    .anyMatch(e -> "TEXT".equals(e.type()) || "MATH".equals(e.type()));
            if (!hasTextOrMath) {
                throw new BusinessException(
                        "FILL_GAPS document must contain text content (TEXT or MATH elements)");
            }

            // Validate input ID matching: every INPUT in content must have a definition
            Set<String> contentInputIds = new HashSet<>();
            for (InputContentElement element : document.content()) {
                if ("INPUT".equals(element.type())) {
                    if (element.id() == null || element.id().isBlank()) {
                        throw new BusinessException("INPUT content element must have a non-blank id");
                    }
                    contentInputIds.add(element.id());
                }
            }

            Set<String> definitionIds = new HashSet<>();
            for (InputDefinition definition : document.inputs()) {
                if (definition.id() == null || definition.id().isBlank()) {
                    throw new BusinessException("Input definition must have a non-blank id");
                }
                definitionIds.add(definition.id());
            }

            if (!contentInputIds.equals(definitionIds)) {
                throw new BusinessException(
                        "FILL_GAPS content input ids must exactly match input definition ids. "
                                + "Content: " + contentInputIds + ", definitions: " + definitionIds);
            }
        }
    }
}
