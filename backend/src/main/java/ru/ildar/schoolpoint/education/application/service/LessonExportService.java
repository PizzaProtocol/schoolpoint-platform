package ru.ildar.schoolpoint.education.application.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.assessment.application.dto.QuestionResponse;
import ru.ildar.schoolpoint.assessment.application.dto.QuestionVersionResponse;
import ru.ildar.schoolpoint.education.application.dto.export.ExportAudience;
import ru.ildar.schoolpoint.education.application.dto.export.ExportBlockChildResponse;
import ru.ildar.schoolpoint.education.application.dto.export.ExportDocumentResponse;
import ru.ildar.schoolpoint.education.application.dto.export.ExportInlineNodeResponse;
import ru.ildar.schoolpoint.education.application.dto.export.ExportLessonBlockResponse;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class LessonExportService {

    /** Текст блока, когда вопрос недоступен (тот же текст, что и в карточке редактора). */
    private static final String UNAVAILABLE_QUESTION_TEXT = "Вопрос недоступен";

    /**
     * Audience-aware export. Filters teacher-only content when {@code audience == STUDENT}.
     * <p>
     * <b>Filtered block types for STUDENT audience:</b>
     * <ul>
     *   <li>{@code CALLOUT} — teacher notes, instructions, and pedagogical annotations</li>
     * </ul>
     * <p>
     * All other printable block types (TEXT, HEADING, QUOTE, MATH, YOUTUBE, IMAGE,
     * FILE, DIVIDER, QUESTION_REFERENCE) are included for both audiences.
     * <p>
     * <b>Block types without a print representation</b> (ACTIVITY_REFERENCE, DRAWING,
     * AUDIO, PDF, EPUB) are skipped for both audiences — they never break the export.
     *
     * @param title    the lesson title
     * @param content  the lesson document content (JSON)
     * @param audience the export audience
     * @return the export document response
     */
    public ExportDocumentResponse toExportDocument(String title, JsonNode content,
                                                   ExportAudience audience) {
        return toExportDocument(title, content, audience, Map.of());
    }

    /**
     * Audience-aware export with the resolved questions of the embedded
     * {@code QUESTION_REFERENCE} blocks.
     * <p>
     * The questions are resolved by the orchestrating service
     * ({@link DocumentExportService}) — this mapper stays free of the question
     * bank, exactly like the exercise export receives its questions from the
     * same orchestrator.
     *
     * @param title     the lesson title
     * @param content   the lesson document content (JSON)
     * @param audience  the export audience
     * @param questions the referenced questions by their id (may be empty)
     * @return the export document response
     */
    public ExportDocumentResponse toExportDocument(String title, JsonNode content,
                                                   ExportAudience audience,
                                                   Map<UUID, QuestionResponse> questions) {
        List<ExportLessonBlockResponse> blocks = new ArrayList<>();

        if (content != null && content.has("blocks") && content.get("blocks").isArray()) {
            ArrayNode blocksArray = (ArrayNode) content.get("blocks");
            for (JsonNode blockNode : blocksArray) {
                if (!isBlockAllowedForAudience(blockNode, audience)) {
                    continue;
                }
                ExportLessonBlockResponse block = mapBlock(blockNode, audience, questions);
                if (block != null) {
                    blocks.add(block);
                }
            }
        }

        return new ExportDocumentResponse.LessonDocument(title, blocks);
    }

    /**
     * Legacy export without audience filtering — includes all block types.
     *
     * @param title   the lesson title
     * @param content the lesson document content (JSON)
     * @return the export document response
     */
    public ExportDocumentResponse toExportDocument(String title, JsonNode content) {
        return toExportDocument(title, content, ExportAudience.TEACHER);
    }

    /**
     * Determines whether a block should be included for the given audience.
     * <p>
     * CALLOUT blocks are teacher-only — they contain pedagogical notes,
     * instructions, and annotations that should not be visible to students.
     */
    private boolean isBlockAllowedForAudience(JsonNode blockNode, ExportAudience audience) {
        String type = blockNode.has("type") ? blockNode.get("type").asText() : "";

        if (audience == ExportAudience.STUDENT) {
            return switch (type) {
                case "TEXT", "HEADING", "QUOTE", "MATH", "YOUTUBE", "IMAGE", "FILE", "DIVIDER",
                     "QUESTION_REFERENCE" -> true;
                case "CALLOUT" -> false;
                default -> false;
            };
        }
        return true;
    }

    private ExportLessonBlockResponse mapBlock(JsonNode blockNode, ExportAudience audience,
                                               Map<UUID, QuestionResponse> questions) {
        if (!blockNode.has("type")) {
            throw new IllegalStateException("Block node missing 'type' field");
        }

        String type = blockNode.get("type").asText();
        String id = blockNode.has("id") ? blockNode.get("id").asText() : "";

        return switch (type) {
            case "TEXT" -> mapTextBlock(blockNode, id);
            case "HEADING" -> mapHeadingBlock(blockNode, id);
            case "QUOTE" -> mapQuoteBlock(blockNode, id);
            case "CALLOUT" -> mapCalloutBlock(blockNode, id);
            case "DIVIDER" -> new ExportLessonBlockResponse.DividerBlock(id);
            case "MATH" -> mapMathBlock(blockNode, id);
            case "YOUTUBE" -> mapYoutubeBlock(blockNode, id);
            case "IMAGE" -> mapImageBlock(blockNode, id);
            case "FILE" -> mapFileBlock(blockNode, id);
            case "QUESTION_REFERENCE" -> mapQuestionReferenceBlock(blockNode, id, audience, questions);
            // Печатного представления нет — блок пропускается (вызывающий код
            // умеет обрабатывать null). Исключение здесь ломало бы экспорт
            // целиком из-за одного неподдерживаемого блока.
            case "ACTIVITY_REFERENCE", "DRAWING", "AUDIO", "PDF", "EPUB" -> null;
            default -> throw new IllegalStateException("Unknown block type: " + type);
        };
    }

    /**
     * Печатное представление блока {@code QUESTION_REFERENCE}.
     * <p>
     * Блок хранит только ссылку на вопрос ({@code data.questionId}), поэтому
     * текст задания берётся из банка вопросов (уже разрешённый вызывающим).
     * Структурированный {@code content} версии даёт последовательность
     * TEXT / MATH / INPUT — INPUT печатается как линия для ответа
     * ({@code .answer-blank}). Задание «Соберите предложение» вместо
     * пропусков печатается набором слов. Локальные ответы, введённые в
     * редакторе, в экспорт не попадают: экспорт строится только из данных
     * урока и вопроса.
     * <p>
     * Недоступный вопрос (удалён или не разрешён) не ломает экспорт: блок
     * печатается с тем же сообщением, что и карточка в редакторе.
     */
    private ExportLessonBlockResponse.QuestionReferenceBlock mapQuestionReferenceBlock(
            JsonNode blockNode, String id, ExportAudience audience,
            Map<UUID, QuestionResponse> questions) {
        JsonNode data = blockNode.get("data");
        String questionId = data != null && data.has("questionId")
                ? data.get("questionId").asText("") : "";

        QuestionResponse question = null;
        if (!questionId.isBlank()) {
            try {
                question = questions.get(UUID.fromString(questionId));
            } catch (IllegalArgumentException ignored) {
                // Некорректный идентификатор в блоке — вопрос недоступен.
            }
        }

        if (question == null) {
            return unavailableQuestionBlock(id);
        }

        QuestionVersionResponse version = selectVersion(question, audience);
        if (version == null) {
            return unavailableQuestionBlock(id);
        }

        List<ExportBlockChildResponse> children =
                ExportContentMapper.mapQuestionBody(version, audience);

        // Эталонный ответ задания «Соберите предложение» (каноническое
        // предложение) — это ОТВЕТ: ученику он не показывается, учителю —
        // показывается, как и правильные ответы к пропускам.
        String answer = null;
        if (audience == ExportAudience.TEACHER
                && ExportContentMapper.SENTENCE_BUILDER_TYPE.equals(version.questionType())
                && version.questionText() != null && !version.questionText().isBlank()) {
            answer = version.questionText();
        }

        return new ExportLessonBlockResponse.QuestionReferenceBlock(
                id,
                version.questionType(),
                ExportContentMapper.meaningfulTitle(version),
                version.points(),
                answer,
                children);
    }

    private ExportLessonBlockResponse.QuestionReferenceBlock unavailableQuestionBlock(String id) {
        return new ExportLessonBlockResponse.QuestionReferenceBlock(
                id, null, null, null, null, ExportContentMapper.mapPlainText(UNAVAILABLE_QUESTION_TEXT));
    }

    /**
     * Выбор версии вопроса — тот же контракт, что и в экспорте упражнений:
     * ученику — опубликованная версия, учителю — текущая (черновик).
     *
     * <p>Черновик ученику не подставляется: если опубликованной версии нет,
     * вопрос недоступен. Иначе ученик получил бы задание, которого он не
     * проходил, — и оценивался бы по другой версии.
     */
    private QuestionVersionResponse selectVersion(QuestionResponse question, ExportAudience audience) {
        if (audience == ExportAudience.STUDENT) {
            return question.publishedVersion();
        }
        return question.currentVersion() != null
                ? question.currentVersion() : question.publishedVersion();
    }

    private ExportLessonBlockResponse.TextBlock mapTextBlock(JsonNode blockNode, String id) {
        JsonNode data = blockNode.get("data");
        List<ExportBlockChildResponse> children = List.of();
        if (data != null && data.has("children")) {
            children = mapBlockChildren(data.get("children"));
        }
        return new ExportLessonBlockResponse.TextBlock(id, children);
    }

    private ExportLessonBlockResponse.HeadingBlock mapHeadingBlock(JsonNode blockNode, String id) {
        JsonNode data = blockNode.get("data");
        int level = 1;
        List<ExportInlineNodeResponse> children = List.of();

        if (data != null) {
            if (data.has("level")) {
                level = data.get("level").asInt(1);
            }
            if (data.has("children")) {
                children = mapInlineNodes(data.get("children"));
            }
        }
        return new ExportLessonBlockResponse.HeadingBlock(id, level, children);
    }

    private ExportLessonBlockResponse.QuoteBlock mapQuoteBlock(JsonNode blockNode, String id) {
        JsonNode data = blockNode.get("data");
        List<ExportBlockChildResponse> children = List.of();
        if (data != null && data.has("children")) {
            children = mapBlockChildren(data.get("children"));
        }
        return new ExportLessonBlockResponse.QuoteBlock(id, children);
    }

    private ExportLessonBlockResponse.CalloutBlock mapCalloutBlock(JsonNode blockNode, String id) {
        JsonNode data = blockNode.get("data");
        String variant = "idea";
        List<ExportBlockChildResponse> children = List.of();

        if (data != null) {
            if (data.has("variant")) {
                variant = data.get("variant").asText("idea");
            }
            if (data.has("children")) {
                children = mapBlockChildren(data.get("children"));
            }
        }

        String label = getCalloutLabel(variant);
        return new ExportLessonBlockResponse.CalloutBlock(id, variant, label, "", children);
    }

    private ExportLessonBlockResponse.MathBlock mapMathBlock(JsonNode blockNode, String id) {
        JsonNode data = blockNode.get("data");
        String latex = "";
        if (data != null && data.has("latex")) {
            latex = data.get("latex").asText("");
        }
        return new ExportLessonBlockResponse.MathBlock(id, latex);
    }

    private ExportLessonBlockResponse.YoutubeBlock mapYoutubeBlock(JsonNode blockNode, String id) {
        JsonNode data = blockNode.get("data");
        String url = "";
        String videoId = null;

        if (data != null) {
            if (data.has("url")) {
                url = data.get("url").asText("");
            }
            if (data.has("videoId")) {
                videoId = data.get("videoId").asText(null);
            }
        }
        return new ExportLessonBlockResponse.YoutubeBlock(id, url, videoId);
    }

    private ExportLessonBlockResponse.ImageBlock mapImageBlock(JsonNode blockNode, String id) {
        JsonNode data = blockNode.get("data");
        String assetId = "";
        String alt = null;
        String caption = null;
        Integer width = null;

        if (data != null) {
            if (data.has("assetId")) {
                assetId = data.get("assetId").asText("");
            }
            if (data.has("alt")) {
                alt = data.get("alt").asText(null);
            }
            if (data.has("caption")) {
                caption = data.get("caption").asText(null);
            }
            if (data.has("width") && data.get("width").isNumber()) {
                width = data.get("width").asInt();
            }
        }

        return new ExportLessonBlockResponse.ImageBlock(id, assetId, alt, caption, width);
    }

    private ExportLessonBlockResponse.FileBlock mapFileBlock(JsonNode blockNode, String id) {
        JsonNode data = blockNode.get("data");
        String title = "Файл";
        if (data != null && data.has("title")) {
            title = data.get("title").asText("Файл");
        }
        return new ExportLessonBlockResponse.FileBlock(id, title);
    }

    private List<ExportBlockChildResponse> mapBlockChildren(JsonNode childrenNode) {
        List<ExportBlockChildResponse> result = new ArrayList<>();
        if (childrenNode == null || !childrenNode.isArray()) {
            return result;
        }

        for (JsonNode child : childrenNode) {
            ExportBlockChildResponse mapped = mapBlockChild(child);
            if (mapped != null) {
                result.add(mapped);
            }
        }
        return result;
    }

    private ExportBlockChildResponse mapBlockChild(JsonNode childNode) {
        if (childNode == null) {
            return null;
        }

        String type = childNode.has("type") ? childNode.get("type").asText() : "";

        if ("paragraph".equals(type)) {
            List<ExportInlineNodeResponse> children = List.of();
            if (childNode.has("children")) {
                children = mapInlineNodes(childNode.get("children"));
            }
            return ExportBlockChildResponse.paragraph(children);
        }

        if ("list".equals(type)) {
            return mapListNode(childNode);
        }

        if ("list-item".equals(type)) {
            // list-item should only appear inside list, but handle gracefully
            return null;
        }

        ExportInlineNodeResponse inline = mapInlineNode(childNode);
        if (inline != null) {
            return ExportBlockChildResponse.paragraph(List.of(inline));
        }

        return null;
    }
    
    private ExportBlockChildResponse mapListNode(JsonNode listNode) {
        if (listNode == null) {
            return null;
        }
        
        boolean ordered = listNode.has("ordered") && listNode.get("ordered").asBoolean(false);
        List<ExportBlockChildResponse.ExportListItemResponse> items = new ArrayList<>();
        
        if (listNode.has("items") && listNode.get("items").isArray()) {
            for (JsonNode itemNode : listNode.get("items")) {
                if (!itemNode.isObject() || !itemNode.has("type") || !"list-item".equals(itemNode.path("type").asText(""))) {
                    continue;
                }
                
                List<ExportBlockChildResponse> itemChildren = new ArrayList<>();
                if (itemNode.has("children") && itemNode.get("children").isArray()) {
                    for (JsonNode child : itemNode.get("children")) {
                        ExportBlockChildResponse mapped = mapBlockChild(child);
                        if (mapped != null) {
                            itemChildren.add(mapped);
                        }
                    }
                }
                
                items.add(new ExportBlockChildResponse.ExportListItemResponse(itemChildren));
            }
        }
        
        return ExportBlockChildResponse.list(ordered, items);
    }

    private List<ExportInlineNodeResponse> mapInlineNodes(JsonNode nodesNode) {
        List<ExportInlineNodeResponse> result = new ArrayList<>();
        if (nodesNode == null || !nodesNode.isArray()) {
            return result;
        }

        for (JsonNode node : nodesNode) {
            ExportInlineNodeResponse mapped = mapInlineNode(node);
            if (mapped != null) {
                result.add(mapped);
            }
        }
        return result;
    }

    private ExportInlineNodeResponse mapInlineNode(JsonNode node) {
        if (node == null) {
            return null;
        }

        String type = node.has("type") ? node.get("type").asText() : "";

        return switch (type) {
            case "text" -> mapTextNode(node);
            case "link" -> mapLinkNode(node);
            case "inline-answer" -> ExportInlineNodeResponse.text("___");
            case "inline-highlight" -> mapInlineHighlight(node);
            case "inline-icon" -> ExportInlineNodeResponse.text("");
            default -> throw new IllegalStateException("Unknown inline node type: " + type);
        };
    }

    private ExportInlineNodeResponse mapInlineHighlight(JsonNode node) {
        String variant = node.has("variant") ? node.get("variant").asText() : "";
        String label = getCalloutLabel(variant);

        List<ExportInlineNodeResponse> children = List.of();
        if (node.has("children") && node.get("children").isArray()) {
            children = mapInlineNodes(node.get("children"));
        }

        return new ExportInlineNodeResponse.ExportHighlightInline(label, children);
    }

    private ExportInlineNodeResponse.ExportTextInline mapTextNode(JsonNode node) {
        String text = node.has("text") ? node.get("text").asText("") : "";
        List<ExportInlineNodeResponse.ExportInlineMark> marks = null;

        if (node.has("marks") && node.get("marks").isArray()) {
            marks = mapMarks(node.get("marks"));
        }

        return new ExportInlineNodeResponse.ExportTextInline(text, marks);
    }

    private ExportInlineNodeResponse.ExportLinkInline mapLinkNode(JsonNode node) {
        String url = node.has("url") ? node.get("url").asText("") : "";
        List<ExportInlineNodeResponse.ExportTextInline> children = List.of();

        if (node.has("children") && node.get("children").isArray()) {
            children = new ArrayList<>();
            for (JsonNode child : node.get("children")) {
                if ("text".equals(child.path("type").asText(""))) {
                    children.add(mapTextNode(child));
                }
            }
        }

        return new ExportInlineNodeResponse.ExportLinkInline(url, children);
    }

    private List<ExportInlineNodeResponse.ExportInlineMark> mapMarks(JsonNode marksNode) {
        List<ExportInlineNodeResponse.ExportInlineMark> marks = new ArrayList<>();
        if (marksNode == null || !marksNode.isArray()) {
            return marks;
        }

        for (JsonNode mark : marksNode) {
            ExportInlineNodeResponse.ExportInlineMark mapped = mapMark(mark);
            if (mapped != null) {
                marks.add(mapped);
            }
        }
        return marks.isEmpty() ? null : marks;
    }

    private ExportInlineNodeResponse.ExportInlineMark mapMark(JsonNode mark) {
        if (mark == null) {
            return null;
        }

        if (mark.isTextual()) {
            String value = mark.asText();
            return switch (value) {
                case "bold", "italic", "underline", "strikethrough", "inlineCode" ->
                        new ExportInlineNodeResponse.ExportInlineMark.SimpleMark(value);
                default -> throw new IllegalStateException("Unknown inline mark value: " + value);
            };
        }

        if (mark.isObject()) {
            String markType = mark.has("type") ? mark.get("type").asText() : "";
            return switch (markType) {
                case "textColor" -> {
                    String color = mark.has("color") ? mark.get("color").asText("#000000") : "#000000";
                    yield new ExportInlineNodeResponse.ExportInlineMark.TextColorMark(color);
                }
                case "fontSize" -> {
                    int value = mark.has("value") ? mark.get("value").asInt(14) : 14;
                    yield new ExportInlineNodeResponse.ExportInlineMark.FontSizeMark(value);
                }
                default -> throw new IllegalStateException("Unknown inline mark type: " + markType);
            };
        }

        throw new IllegalStateException("Unknown inline mark format: " + mark.getNodeType());
    }

    private String getCalloutLabel(String variant) {
        return switch (variant) {
            case "idea" -> "Идея";
            case "warning" -> "Внимание";
            case "important" -> "Важно";
            case "goal" -> "Цель";
            case "remember" -> "Запомни";
            case "attention" -> "Обрати внимание";
            case "rule" -> "Правило";
            case "question" -> "Вопрос";
            case "tip" -> "Совет";
            case "main" -> "Главное";
            default -> throw new IllegalStateException("Unknown callout variant: " + variant);
        };
    }
}