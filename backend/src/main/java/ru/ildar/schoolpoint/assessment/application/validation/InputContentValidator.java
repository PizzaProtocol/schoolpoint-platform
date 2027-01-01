package ru.ildar.schoolpoint.assessment.application.validation;

import java.math.BigDecimal;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputContentElement;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputDefinition;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputQuestionContent;
import ru.ildar.schoolpoint.assessment.domain.EvaluationMode;
import ru.ildar.schoolpoint.assessment.domain.InputType;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.education.domain.document.BlockValidationException;
import ru.ildar.schoolpoint.education.domain.document.YoutubeBlockValidator;

/**
 * Единственный источник структурной валидации контента INPUT-вопроса.
 *
 * <p>Правила:
 * <ul>
 *   <li>Типы элементов: только TEXT и INPUT (старый формат) или только TEXT (новый формат).</li>
 *   <li>TEXT требует {@code value}.</li>
 *   <li>Старый формат: INPUT требует непустой {@code id}.</li>
 *   <li>Новый формат: Inline answer ID извлекается из HTML.</li>
 *   <li>Идентификаторы INPUT-элементов уникальны; content-поля и definition'ы соответствуют
 *       один-в-один (нет ни лишних, ни недостающих).</li>
 *   <li>У каждого поля хотя бы один непустой правильный ответ.</li>
 *   <li>NUMBER/DECIMAL: каждый правильный ответ парсится как число; DECIMAL допускает
 *       только один десятичный разделитель ({@code 2.5}, {@code 2,5}, но не {@code 1,234,567}).</li>
 *   <li>{@code caseSensitive} имеет смысл только для TEXT.</li>
 * </ul>
 */
@Component
public class InputContentValidator {

    private static final Logger log = LoggerFactory.getLogger(InputContentValidator.class);
    private static final Pattern DECIMAL_PATTERN = Pattern.compile("^-?\\d+([.,]\\d+)?$");
    private static final Pattern INLINE_ANSWER_PATTERN = Pattern.compile(
            "<span[^>]*class=\"inline-answer\"[^>]*data-answer-id=\"([^\"]+)\"[^>]*>.*?</span>",
            Pattern.DOTALL);
    private static final String ELEMENT_TYPE_TEXT = "TEXT";
    private static final String ELEMENT_TYPE_INPUT = "INPUT";
    private static final String ELEMENT_TYPE_MATH = "MATH";
    private static final String ELEMENT_TYPE_YOUTUBE = "YOUTUBE";
    private static final YoutubeBlockValidator YOUTUBE_VALIDATOR = new YoutubeBlockValidator();

    public void validate(InputQuestionContent content) {
        validate(content, false);
    }

    public void validate(InputQuestionContent content, boolean isDraft) {
        log.info("[TaskEditor][InputValidator] START — content.present={} content-null={} content-empty={} inputs-null={} inputs-empty={} isDraft={}",
                content != null,
                content != null && content.content() == null,
                content != null && content.content() != null && content.content().isEmpty(),
                content != null && content.inputs() == null,
                content != null && content.inputs() != null && content.inputs().isEmpty(),
                isDraft);
        if (content == null) {
            throw new BusinessException("INPUT question must have content");
        }
        QuestionContentSchemaValidator.validate(content);
        validateYoutubeElements(content.content());
        if (content.content() == null || content.content().isEmpty()) {
            if (isDraft && isEmptyContent(content)) {
                log.info("[TaskEditor][InputValidator] EMPTY DRAFT ALLOWED — content is empty");
                return;
            }
            log.warn("[TaskEditor][InputValidator] EMPTY CONTENT — content={} inputs={}", content.content(), content.inputs());
            throw new BusinessException("INPUT question content must not be empty");
        }
        if (content.inputs() == null || content.inputs().isEmpty()) {
            boolean hasInputElements = content.content().stream()
                    .anyMatch(e -> ELEMENT_TYPE_INPUT.equals(e.type()));
            if (isDraft) {
                log.info("[TaskEditor][InputValidator] DRAFT WITHOUT DEFINITIONS ALLOWED — content.size={} hasInputElements={}",
                        content.content().size(), hasInputElements);
                return;
            }
            log.warn("[TaskEditor][InputValidator] EMPTY INPUTS — content.size={} inputs={}", content.content().size(), content.inputs());
            throw new BusinessException("INPUT question must have at least one input");
        }

        log.info("[TaskEditor][InputValidator] content.size={} inputs.size={}", content.content().size(), content.inputs().size());

        List<String> contentInputIds = validateElements(content.content());

        if (contentInputIds.isEmpty()) {
            log.warn("[TaskEditor][InputValidator] NO INPUT ELEMENTS or INLINE ANSWERS in content — types={}", content.content().stream().map(InputContentElement::type).toList());
            throw new BusinessException("INPUT question content must contain at least one INPUT element or inline answer");
        }

        Set<String> definitionIds = validateDefinitions(content.inputs());

        if (!Set.copyOf(contentInputIds).equals(definitionIds)) {
            log.warn("[TaskEditor][InputValidator] ID MISMATCH — contentIds={} definitionIds={}", contentInputIds, definitionIds);
            throw new BusinessException(
                    "Content input ids must exactly match input definition ids. "
                            + "Content: " + contentInputIds + ", definitions: " + definitionIds);
        }

        log.info("[TaskEditor][InputValidator] SUCCESS — contentIds={} definitionIds={}", contentInputIds, definitionIds);
    }

    private boolean isEmptyContent(InputQuestionContent content) {
        boolean isContentEmpty = content.content() == null || content.content().isEmpty();
        boolean isInputsEmpty = content.inputs() == null || content.inputs().isEmpty();
        return isContentEmpty && isInputsEmpty;
    }

    private void validateYoutubeElements(List<InputContentElement> elements) {
        if (elements == null) {
            return;
        }
        for (InputContentElement element : elements) {
            if (ELEMENT_TYPE_YOUTUBE.equals(element.type())) {
                validateYoutubeElement(element);
            }
        }
    }

    private void validateYoutubeElement(InputContentElement element) {
        if (element.position() != null) {
            throw new BusinessException("YOUTUBE content element must not have position/x/y");
        }
        JsonNode data = element.data();
        if (data == null || !data.isObject()) {
            throw new BusinessException("YOUTUBE content element must have a data object");
        }
        try {
            YOUTUBE_VALIDATOR.validateQuestionData(data);
        } catch (BlockValidationException e) {
            throw new BusinessException("Invalid YOUTUBE content element: " + e.getMessage(), e);
        }
    }

    private List<String> validateElements(List<InputContentElement> elements) {
        Set<String> ids = new HashSet<>();
        boolean hasOldFormat = false;
        boolean hasNewFormat = false;

        for (InputContentElement element : elements) {
            switch (element.type()) {
                case ELEMENT_TYPE_TEXT -> {
                    if (element.value() == null) {
                        throw new BusinessException("TEXT content element must have a value");
                    }
                    // Check for inline answers in new format
                    List<String> inlineIds = extractInlineAnswerIds(element.value());
                    if (!inlineIds.isEmpty()) {
                        hasNewFormat = true;
                        for (String id : inlineIds) {
                            if (!ids.add(id)) {
                                throw new BusinessException("Duplicate inline answer id in content: " + id);
                            }
                        }
                    }
                }
                case ELEMENT_TYPE_MATH -> {
                    if (element.value() == null) {
                        throw new BusinessException("MATH content element must have a value");
                    }
                }
                case ELEMENT_TYPE_INPUT -> {
                    hasOldFormat = true;
                    if (element.id() == null || element.id().isBlank()) {
                        throw new BusinessException("INPUT content element must have a non-blank id");
                    }
                    if (!ids.add(element.id())) {
                        throw new BusinessException("Duplicate input id in content: " + element.id());
                    }
                }
                case ELEMENT_TYPE_YOUTUBE -> validateYoutubeElement(element);
                default -> throw new BusinessException(
                        "Invalid content element type: " + element.type() + ". Allowed: TEXT, INPUT, MATH, YOUTUBE");
            }
        }

        // Validate format consistency
        if (hasOldFormat && hasNewFormat) {
            throw new BusinessException("Cannot mix old format (INPUT elements) and new format (inline answers) in the same content");
        }

        return List.copyOf(ids);
    }

    /**
     * Extract inline answer IDs from HTML content.
     * Used for new format where inline answers are embedded in TEXT elements.
     */
    private List<String> extractInlineAnswerIds(String html) {
        List<String> ids = new java.util.ArrayList<>();
        Matcher matcher = INLINE_ANSWER_PATTERN.matcher(html);
        while (matcher.find()) {
            String id = matcher.group(1);
            if (id != null && !id.isBlank()) {
                ids.add(id);
            }
        }
        return ids;
    }

    private Set<String> validateDefinitions(List<InputDefinition> definitions) {
        Set<String> ids = new HashSet<>();
        for (InputDefinition definition : definitions) {
            if (definition.id() == null || definition.id().isBlank()) {
                throw new BusinessException("Input definition must have a non-blank id");
            }
            if (!ids.add(definition.id())) {
                throw new BusinessException("Duplicate input definition id: " + definition.id());
            }
            if (definition.inputType() == null) {
                throw new BusinessException("Input definition must have an inputType: " + definition.id());
            }
            if (definition.caseSensitive() && definition.inputType() != InputType.TEXT) {
                throw new BusinessException(
                        "caseSensitive is only applicable to TEXT inputs, but input '" + definition.id()
                                + "' has inputType " + definition.inputType());
            }
            validateCorrectAnswers(definition);
        }
        return ids;
    }

    private void validateCorrectAnswers(InputDefinition definition) {
        EvaluationMode mode = definition.effectiveEvaluationMode();

        // NO_EVALUATION: correctAnswers is optional (data capture only, no validation needed)
        if (mode == EvaluationMode.NO_EVALUATION) {
            if (definition.correctAnswers() != null && !definition.correctAnswers().isEmpty()) {
                // If answers are provided, validate their format anyway
                validateAnswerFormats(definition);
            }
            return;
        }

        // IMMEDIATE / DEFERRED: correctAnswers is required
        if (definition.correctAnswers() == null || definition.correctAnswers().isEmpty()) {
            throw new BusinessException(
                    "Input '" + definition.id() + "' must have at least one correct answer");
        }
        validateAnswerFormats(definition);
    }

    private void validateAnswerFormats(InputDefinition definition) {
        for (String answer : definition.correctAnswers()) {
            if (answer == null || answer.isBlank()) {
                throw new BusinessException(
                        "Input '" + definition.id() + "' must not have blank correct answers");
            }
            switch (definition.inputType()) {
                case NUMBER -> parseNumber(definition, answer);
                case DECIMAL -> parseDecimal(definition, answer);
                case TEXT -> { }
            }
        }
    }

    private void parseNumber(InputDefinition definition, String answer) {
        try {
            new BigDecimal(answer.trim());
        } catch (NumberFormatException e) {
            throw new BusinessException(
                    "Input '" + definition.id() + "' has invalid NUMBER correct answer: " + answer);
        }
    }

    private void parseDecimal(InputDefinition definition, String answer) {
        String trimmed = answer.trim();
        if (!DECIMAL_PATTERN.matcher(trimmed).matches()) {
            throw new BusinessException(
                    "Input '" + definition.id() + "' has invalid DECIMAL correct answer: " + answer
                            + ". Allowed formats: 2.5, 2,5, 10, 10.25, 10,25");
        }
        try {
            new BigDecimal(trimmed.replace(',', '.'));
        } catch (NumberFormatException e) {
            throw new BusinessException(
                    "Input '" + definition.id() + "' has invalid DECIMAL correct answer: " + answer);
        }
    }
}
