package ru.ildar.schoolpoint.education.application.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import ru.ildar.schoolpoint.assessment.application.dto.QuestionResponse;
import ru.ildar.schoolpoint.assessment.application.dto.QuestionVersionResponse;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputContentElement;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputDefinition;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputQuestionContent;
import ru.ildar.schoolpoint.assessment.application.dto.sentence.SentenceBuilderContent;
import ru.ildar.schoolpoint.assessment.application.dto.sentence.SentenceToken;
import ru.ildar.schoolpoint.assessment.domain.AnswerFeedbackMode;
import ru.ildar.schoolpoint.assessment.domain.InputType;
import ru.ildar.schoolpoint.education.application.dto.export.ExportAudience;
import ru.ildar.schoolpoint.education.application.dto.export.ExportBlockChildResponse;
import ru.ildar.schoolpoint.education.application.dto.export.ExportDocumentResponse;
import ru.ildar.schoolpoint.education.application.dto.export.ExportInlineNodeResponse;
import ru.ildar.schoolpoint.education.application.dto.export.ExportLessonBlockResponse;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class LessonExportServiceTest {

    private LessonExportService exportService;
    private ObjectMapper objectMapper;

    @BeforeEach
    void setUp() {
        exportService = new LessonExportService();
        objectMapper = new ObjectMapper();
    }

    @Test
    void testStudentAudienceFiltersCallout() {
        ObjectNode content = objectMapper.createObjectNode();
        ArrayNode blocks = content.putArray("blocks");

        // Valid TEXT block structure using 'children' instead of 'blocks'
        ObjectNode textBlock = blocks.addObject();
        textBlock.put("type", "TEXT");
        textBlock.put("id", "1");
        ArrayNode textChildren = textBlock.putObject("data").putArray("children");
        ObjectNode paragraph = textChildren.addObject();
        paragraph.put("type", "paragraph");
        paragraph.putArray("children").addObject().put("type", "text").put("text", "Hello");

        ObjectNode calloutBlock = blocks.addObject();
        calloutBlock.put("type", "CALLOUT");
        calloutBlock.put("id", "2");
        calloutBlock.putObject("data").put("variant", "idea");

        // Test STUDENT audience (should drop CALLOUT)
        ExportDocumentResponse studentResponse = exportService.toExportDocument("Lesson", content, ExportAudience.STUDENT);
        List<ExportLessonBlockResponse> studentBlocks = ((ExportDocumentResponse.LessonDocument) studentResponse).blocks();
        assertThat(studentBlocks).hasSize(1);
        assertThat(studentBlocks.get(0)).isInstanceOf(ExportLessonBlockResponse.TextBlock.class);

        // Test TEACHER audience (should keep CALLOUT)
        ExportDocumentResponse teacherResponse = exportService.toExportDocument("Lesson", content, ExportAudience.TEACHER);
        List<ExportLessonBlockResponse> teacherBlocks = ((ExportDocumentResponse.LessonDocument) teacherResponse).blocks();
        assertThat(teacherBlocks).hasSize(2);
        assertThat(teacherBlocks.get(1)).isInstanceOf(ExportLessonBlockResponse.CalloutBlock.class);
    }

    @Test
    void testSecurityPlaintextHandlingOfScriptTags() {
        ObjectNode content = objectMapper.createObjectNode();
        ArrayNode blocks = content.putArray("blocks");
        ObjectNode textBlock = blocks.addObject();
        textBlock.put("type", "TEXT");
        textBlock.put("id", "1");

        ArrayNode children = textBlock.putObject("data").putArray("children");
        ObjectNode para = children.addObject();
        para.put("type", "paragraph");
        ArrayNode paraChildren = para.putArray("children");

        String maliciousPayload = "<script>alert('XSS')</script>";
        ObjectNode textNode = paraChildren.addObject();
        textNode.put("type", "text");
        textNode.put("text", maliciousPayload);

        ExportDocumentResponse response = exportService.toExportDocument("Lesson", content, ExportAudience.TEACHER);
        assertThat(response).isInstanceOf(ExportDocumentResponse.LessonDocument.class);
        
        ExportLessonBlockResponse.TextBlock block = (ExportLessonBlockResponse.TextBlock) 
                ((ExportDocumentResponse.LessonDocument) response).blocks().get(0);
        
        ExportBlockChildResponse.ParagraphBlockChild paragraphBlock = (ExportBlockChildResponse.ParagraphBlockChild) 
                block.children().get(0);
        
        ExportInlineNodeResponse.ExportTextInline inlineText = (ExportInlineNodeResponse.ExportTextInline) 
                paragraphBlock.children().get(0);

        // Verify mapper treats payload strictly as plain text (no escaping/stripping or interpretation)
        assertThat(inlineText.text()).isEqualTo(maliciousPayload);
    }

    @Test
    void testComplexInlineNodesMapping() {
        ObjectNode content = objectMapper.createObjectNode();
        ArrayNode blocks = content.putArray("blocks");
        ObjectNode textBlock = blocks.addObject();
        textBlock.put("type", "TEXT");
        textBlock.put("id", "1");

        ArrayNode paraChildren = textBlock.putObject("data").putArray("children")
                .addObject().put("type", "paragraph").putArray("children");

        // 1. Link node
        ObjectNode linkNode = paraChildren.addObject();
        linkNode.put("type", "link");
        linkNode.put("url", "https://example.com");
        linkNode.putArray("children").addObject().put("type", "text").put("text", "Docs");

        // 2. Highlight node with children
        ObjectNode highlightNode = paraChildren.addObject();
        highlightNode.put("type", "inline-highlight");
        highlightNode.put("variant", "important");
        highlightNode.putArray("children").addObject().put("type", "text").put("text", "Key info");

        // 3. Inline answer
        ObjectNode answerNode = paraChildren.addObject();
        answerNode.put("type", "inline-answer");

        // 4. Inline icon
        ObjectNode iconNode = paraChildren.addObject();
        iconNode.put("type", "inline-icon");

        ExportDocumentResponse response = exportService.toExportDocument("Lesson", content, ExportAudience.TEACHER);
        List<ExportLessonBlockResponse> resultBlocks = ((ExportDocumentResponse.LessonDocument) response).blocks();
        
        assertThat(resultBlocks).hasSize(1);
        ExportLessonBlockResponse.TextBlock block = (ExportLessonBlockResponse.TextBlock) resultBlocks.get(0);
        List<ExportInlineNodeResponse> inlines = ((ExportBlockChildResponse.ParagraphBlockChild) block.children().get(0)).children();

        assertThat(inlines).hasSize(4);
        assertThat(inlines.get(0)).isInstanceOf(ExportInlineNodeResponse.ExportLinkInline.class);
        assertThat(inlines.get(1)).isInstanceOf(ExportInlineNodeResponse.ExportHighlightInline.class);
        assertThat(((ExportInlineNodeResponse.ExportHighlightInline) inlines.get(1)).label()).isEqualTo("Важно");
        assertThat(inlines.get(2)).isInstanceOf(ExportInlineNodeResponse.ExportTextInline.class);
        assertThat(((ExportInlineNodeResponse.ExportTextInline) inlines.get(2)).text()).isEqualTo("___");
        assertThat(inlines.get(3)).isInstanceOf(ExportInlineNodeResponse.ExportTextInline.class);
        assertThat(((ExportInlineNodeResponse.ExportTextInline) inlines.get(3)).text()).isEqualTo("");
    }

    @Test
    void testImageAndMediaBlocks() {
        ObjectNode content = objectMapper.createObjectNode();
        ArrayNode blocks = content.putArray("blocks");

        ObjectNode image = blocks.addObject();
        image.put("type", "IMAGE");
        image.put("id", "img1");
        ObjectNode imgData = image.putObject("data");
        imgData.put("assetId", "uuid-asset-123");
        imgData.put("alt", "Diagram");
        imgData.put("caption", "Architecture overview");

        ObjectNode youtube = blocks.addObject();
        youtube.put("type", "YOUTUBE");
        youtube.put("id", "yt1");
        youtube.putObject("data").put("url", "https://youtube.com/watch?v=xyz").put("videoId", "xyz");

        ExportDocumentResponse response = exportService.toExportDocument("Lesson", content, ExportAudience.TEACHER);
        List<ExportLessonBlockResponse> resultBlocks = ((ExportDocumentResponse.LessonDocument) response).blocks();

        assertThat(resultBlocks).hasSize(2);
        
        ExportLessonBlockResponse.ImageBlock imgBlock = (ExportLessonBlockResponse.ImageBlock) resultBlocks.get(0);
        assertThat(imgBlock.src()).isEqualTo("uuid-asset-123");
        assertThat(imgBlock.alt()).isEqualTo("Diagram");
        assertThat(imgBlock.caption()).isEqualTo("Architecture overview");

        ExportLessonBlockResponse.YoutubeBlock ytBlock = (ExportLessonBlockResponse.YoutubeBlock) resultBlocks.get(1);
        assertThat(ytBlock.url()).isEqualTo("https://youtube.com/watch?v=xyz");
        assertThat(ytBlock.videoId()).isEqualTo("xyz");
    }

    @Test
    void testQuoteAndContentBlocks() {
        ObjectNode content = objectMapper.createObjectNode();
        ArrayNode blocks = content.putArray("blocks");

        ObjectNode quote = blocks.addObject();
        quote.put("type", "QUOTE");
        quote.put("id", "q1");
        ArrayNode quoteChildren = quote.putObject("data").putArray("children");
        quoteChildren.addObject().put("type", "paragraph").putArray("children")
                .addObject().put("type", "text").put("text", "Quoted text");

        ExportDocumentResponse response = exportService.toExportDocument("Lesson", content, ExportAudience.TEACHER);
        List<ExportLessonBlockResponse> resultBlocks = ((ExportDocumentResponse.LessonDocument) response).blocks();

        assertThat(resultBlocks).hasSize(1);
        ExportLessonBlockResponse.QuoteBlock quoteBlock = (ExportLessonBlockResponse.QuoteBlock) resultBlocks.get(0);
        assertThat(quoteBlock.children()).isNotEmpty();
    }

    @ParameterizedTest
    @ValueSource(strings = {"ACTIVITY_REFERENCE", "DRAWING", "AUDIO", "PDF", "EPUB"})
    void testBlocksWithoutPrintRepresentationAreSkipped(String blockType) {
        ObjectNode content = objectMapper.createObjectNode();
        ArrayNode blocks = content.putArray("blocks");
        ObjectNode block = blocks.addObject();
        block.put("type", blockType);
        block.put("id", "1");

        // Блок без печатного представления не ломает экспорт — он пропускается.
        for (ExportAudience audience : ExportAudience.values()) {
            ExportDocumentResponse response =
                    exportService.toExportDocument("Lesson", content, audience);

            List<ExportLessonBlockResponse> resultBlocks =
                    ((ExportDocumentResponse.LessonDocument) response).blocks();

            assertThat(resultBlocks).isEmpty();
        }
    }

    @Test
    void testUnsupportedBlockDoesNotBreakTeacherExportOfOtherBlocks() {
        // Регрессия: урок с аудио-блоком отдавал HTTP 500 на весь экспорт
        // (UnsupportedOperationException), и PDF не скачивался вообще.
        ObjectNode content = objectMapper.createObjectNode();
        ArrayNode blocks = content.putArray("blocks");

        ObjectNode textBlock = blocks.addObject();
        textBlock.put("type", "TEXT");
        textBlock.put("id", "text-1");
        ArrayNode textChildren = textBlock.putObject("data").putArray("children");
        ObjectNode paragraph = textChildren.addObject();
        paragraph.put("type", "paragraph");
        paragraph.putArray("children").addObject().put("type", "text").put("text", "Hello");

        ObjectNode audioBlock = blocks.addObject();
        audioBlock.put("type", "AUDIO");
        audioBlock.put("id", "audio-1");
        audioBlock.putObject("data").put("assetId", "asset-1");

        ExportDocumentResponse response =
                exportService.toExportDocument("Lesson", content, ExportAudience.TEACHER);

        List<ExportLessonBlockResponse> resultBlocks =
                ((ExportDocumentResponse.LessonDocument) response).blocks();

        // Печатный блок сохранён, непечатный — пропущен, экспорт не упал.
        assertThat(resultBlocks).hasSize(1);
        assertThat(resultBlocks.get(0)).isInstanceOf(ExportLessonBlockResponse.TextBlock.class);
    }

    @Test
    void testUnknownBlockThrowsException() {
        ObjectNode content = objectMapper.createObjectNode();
        ArrayNode blocks = content.putArray("blocks");
        ObjectNode block = blocks.addObject();
        block.put("type", "INVALID_BLOCK");
        block.put("id", "1");

        assertThatThrownBy(() -> exportService.toExportDocument("Lesson", content, ExportAudience.TEACHER))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("Unknown block type: INVALID_BLOCK");
    }

    /* ── QUESTION_REFERENCE — печатное представление задания ─────────────── */

    private static final UUID QUESTION_ID = UUID.fromString("11111111-1111-4111-8111-111111111111");
    private static final UUID OTHER_QUESTION_ID = UUID.fromString("22222222-2222-4222-8222-222222222222");

    private ObjectNode questionReferenceBlock(ArrayNode blocks, String id, UUID questionId) {
        ObjectNode block = blocks.addObject();
        block.put("type", "QUESTION_REFERENCE");
        block.put("id", id);
        ObjectNode data = block.putObject("data");
        data.put("activityId", 42);
        data.put("questionId", questionId.toString());
        return block;
    }

    private QuestionResponse questionWithBlanks() {
        InputQuestionContent content = new InputQuestionContent(
                List.of(
                        new InputContentElement("TEXT", "2 + 2 = ", null, null),
                        new InputContentElement("INPUT", null, "p1", null),
                        new InputContentElement("TEXT", ", а ", null, null),
                        new InputContentElement("INPUT", null, "p2", null)),
                List.of(
                        new InputDefinition("p1", InputType.NUMBER, List.of("4"), false),
                        new InputDefinition("p2", InputType.TEXT, List.of("y"), false)));
        QuestionVersionResponse version = questionVersion(content, "2 + 2 = ?");
        return new QuestionResponse(QUESTION_ID, 1L, 7L, version, version, null,
                Instant.parse("2026-01-01T00:00:00Z"), Instant.parse("2026-01-01T00:00:00Z"),
                1L, List.of(version));
    }

    /** Вопрос, у которого есть только черновик (опубликованной версии нет). */
    private QuestionResponse questionWithDraftOnly() {
        InputQuestionContent content = new InputQuestionContent(
                List.of(
                        new InputContentElement("TEXT", "2 + 2 = ", null, null),
                        new InputContentElement("INPUT", null, "p1", null),
                        new InputContentElement("TEXT", ", а ", null, null),
                        new InputContentElement("INPUT", null, "p2", null)),
                List.of(
                        new InputDefinition("p1", InputType.NUMBER, List.of("4"), false),
                        new InputDefinition("p2", InputType.TEXT, List.of("y"), false)));
        QuestionVersionResponse version = questionVersion(content, "2 + 2 = ?");
        return new QuestionResponse(QUESTION_ID, 1L, 7L, version, null, null,
                Instant.parse("2026-01-01T00:00:00Z"), Instant.parse("2026-01-01T00:00:00Z"),
                1L, List.of(version));
    }

    private QuestionResponse questionWithoutStructuredContent() {
        QuestionVersionResponse version = questionVersion(null, "Обычный вопрос без пропусков");
        return new QuestionResponse(OTHER_QUESTION_ID, 1L, 7L, version, version, null,
                Instant.parse("2026-01-01T00:00:00Z"), Instant.parse("2026-01-01T00:00:00Z"),
                1L, List.of(version));
    }

    /**
     * Задание «Соберите предложение» — реальные данные вопроса из урока
     * «Первый урок по PS»: content = набор слов, question_text = каноническое
     * предложение (это ОТВЕТ задания).
     */
    private static final String SENTENCE_BUILDER_ANSWER = "I get up at seven o'clock.";

    private QuestionResponse sentenceBuilderQuestion() {
        SentenceBuilderContent content = new SentenceBuilderContent(List.of(
                new SentenceToken("4a0d8ed6-e567-4a57-94f6-46f6fb2a8612", "I"),
                new SentenceToken("84cd9ebb-6461-4035-a1d7-5f19d1fa26c1", "get"),
                new SentenceToken("91156970-69be-4bf5-a0de-beb535e061e0", "up"),
                new SentenceToken("bcdd133a-47b9-4bb4-a07e-04b1c48e72e8", "at"),
                new SentenceToken("e870d216-b894-4c33-9389-5d0ea24cd276", "seven"),
                new SentenceToken("72ba335f-427a-44d1-9158-55b212e5eb76", "o'clock.")));
        QuestionVersionResponse version = new QuestionVersionResponse(
                UUID.randomUUID(), 1, "Вопрос 3", SENTENCE_BUILDER_ANSWER, "", "SENTENCE_BUILDER", 1, 10, null,
                "DRAFT", "SCHOOL", null, null, null, 1L, List.of(), List.of(),
                null, content, AnswerFeedbackMode.IMMEDIATE, Instant.parse("2026-01-01T00:00:00Z"));
        return new QuestionResponse(OTHER_QUESTION_ID, 1L, 7L, version, version, null,
                Instant.parse("2026-01-01T00:00:00Z"), Instant.parse("2026-01-01T00:00:00Z"),
                1L, List.of(version));
    }

    /**
     * Задание «Соберите предложение» без набора слов: публикация содержимое
     * этого типа не проверяет, поэтому задание без слов может быть опубликовано
     * и попасть в урок.
     */
    private QuestionResponse sentenceBuilderQuestionWithoutWords() {
        SentenceBuilderContent content = new SentenceBuilderContent(List.of());
        QuestionVersionResponse version = new QuestionVersionResponse(
                UUID.randomUUID(), 1, "Вопрос 3", SENTENCE_BUILDER_ANSWER, "", "SENTENCE_BUILDER", 1, 10, null,
                "PUBLISHED", "SCHOOL", null, null, null, 1L, List.of(), List.of(),
                null, content, AnswerFeedbackMode.IMMEDIATE, Instant.parse("2026-01-01T00:00:00Z"));
        return new QuestionResponse(OTHER_QUESTION_ID, 1L, 7L, version, version, null,
                Instant.parse("2026-01-01T00:00:00Z"), Instant.parse("2026-01-01T00:00:00Z"),
                1L, List.of(version));
    }

    private QuestionVersionResponse questionVersion(InputQuestionContent content, String questionText) {
        return new QuestionVersionResponse(
                UUID.randomUUID(), 1, "Задание", questionText, "", "INPUT", 1, 2, null,
                "DRAFT", "SCHOOL", null, null, null, 1L, List.of(), List.of(),
                content, null, AnswerFeedbackMode.IMMEDIATE, Instant.parse("2026-01-01T00:00:00Z"));
    }

    private List<ExportInlineNodeResponse> inlineNodes(ExportLessonBlockResponse.QuestionReferenceBlock block) {
        List<ExportInlineNodeResponse> nodes = new ArrayList<>();
        for (ExportBlockChildResponse child : block.children()) {
            nodes.addAll(((ExportBlockChildResponse.ParagraphBlockChild) child).children());
        }
        return nodes;
    }

    @Test
    void testQuestionReferenceExportsTaskTextWithAnswerBlanksForStudent() {
        ObjectNode content = objectMapper.createObjectNode();
        ArrayNode blocks = content.putArray("blocks");
        questionReferenceBlock(blocks, "qr-1", QUESTION_ID);

        ExportDocumentResponse response = exportService.toExportDocument(
                "Lesson", content, ExportAudience.STUDENT, Map.of(QUESTION_ID, questionWithBlanks()));

        List<ExportLessonBlockResponse> resultBlocks =
                ((ExportDocumentResponse.LessonDocument) response).blocks();
        assertThat(resultBlocks).hasSize(1);
        assertThat(resultBlocks.get(0)).isInstanceOf(ExportLessonBlockResponse.QuestionReferenceBlock.class);

        List<ExportInlineNodeResponse> nodes = inlineNodes(
                (ExportLessonBlockResponse.QuestionReferenceBlock) resultBlocks.get(0));
        // Текст задания и два места для ввода (печатаются линиями).
        assertThat(nodes).hasSize(4);
        assertThat(nodes.get(0)).isInstanceOf(ExportInlineNodeResponse.ExportTextInline.class);
        assertThat(((ExportInlineNodeResponse.ExportTextInline) nodes.get(0)).text()).isEqualTo("2 + 2 = ");
        assertThat(nodes.get(1)).isInstanceOf(ExportInlineNodeResponse.ExportInputInline.class);
        assertThat(((ExportInlineNodeResponse.ExportInputInline) nodes.get(1)).inputId()).isEqualTo("p1");
        assertThat(nodes.get(3)).isInstanceOf(ExportInlineNodeResponse.ExportInputInline.class);
        assertThat(((ExportInlineNodeResponse.ExportInputInline) nodes.get(3)).inputId()).isEqualTo("p2");
        // У ученика правильных ответов в документе нет.
        assertThat(((ExportInlineNodeResponse.ExportInputInline) nodes.get(1)).correctAnswer()).isNull();
    }

    @Test
    void testQuestionReferenceKeepsCorrectAnswersForTeacher() {
        ObjectNode content = objectMapper.createObjectNode();
        ArrayNode blocks = content.putArray("blocks");
        questionReferenceBlock(blocks, "qr-1", QUESTION_ID);

        ExportDocumentResponse response = exportService.toExportDocument(
                "Lesson", content, ExportAudience.TEACHER, Map.of(QUESTION_ID, questionWithBlanks()));

        List<ExportInlineNodeResponse> nodes = inlineNodes(
                (ExportLessonBlockResponse.QuestionReferenceBlock)
                        ((ExportDocumentResponse.LessonDocument) response).blocks().get(0));
        assertThat(((ExportInlineNodeResponse.ExportInputInline) nodes.get(1)).correctAnswer()).isEqualTo("4");
    }

    /**
     * Выбор версии вопроса: ученик работает с ОПУБЛИКОВАННОЙ версией, автор
     * (учитель) предварительно просматривает черновую. Черновик ученику не
     * подставляется автоматически — без опубликованной версии вопрос недоступен.
     */
    @Test
    void testStudentExportDoesNotFallBackToDraftQuestionVersion() {
        ObjectNode content = objectMapper.createObjectNode();
        ArrayNode blocks = content.putArray("blocks");
        questionReferenceBlock(blocks, "qr-1", QUESTION_ID);

        ExportDocumentResponse response = exportService.toExportDocument(
                "Lesson", content, ExportAudience.STUDENT, Map.of(QUESTION_ID, questionWithDraftOnly()));

        List<ExportLessonBlockResponse> resultBlocks =
                ((ExportDocumentResponse.LessonDocument) response).blocks();
        assertThat(resultBlocks).hasSize(1);
        // Черновик не показан ученику: вопрос недоступен.
        List<ExportInlineNodeResponse> nodes = inlineNodes(
                (ExportLessonBlockResponse.QuestionReferenceBlock) resultBlocks.get(0));
        assertThat(nodes).hasSize(1);
        assertThat(((ExportInlineNodeResponse.ExportTextInline) nodes.get(0)).text())
                .isEqualTo("Вопрос недоступен");
    }

    @Test
    void testTeacherExportUsesDraftQuestionVersion() {
        ObjectNode content = objectMapper.createObjectNode();
        ArrayNode blocks = content.putArray("blocks");
        questionReferenceBlock(blocks, "qr-1", QUESTION_ID);

        ExportDocumentResponse response = exportService.toExportDocument(
                "Lesson", content, ExportAudience.TEACHER, Map.of(QUESTION_ID, questionWithDraftOnly()));

        List<ExportLessonBlockResponse> resultBlocks =
                ((ExportDocumentResponse.LessonDocument) response).blocks();
        assertThat(resultBlocks).hasSize(1);
        // Автор видит черновую версию — с текстом задания и местами для ввода.
        List<ExportInlineNodeResponse> nodes = inlineNodes(
                (ExportLessonBlockResponse.QuestionReferenceBlock) resultBlocks.get(0));
        assertThat(nodes).hasSize(4);
        assertThat(((ExportInlineNodeResponse.ExportTextInline) nodes.get(0)).text()).isEqualTo("2 + 2 = ");
    }

    @Test
    void testMultipleQuestionReferenceBlocksAreExported() {
        ObjectNode content = objectMapper.createObjectNode();
        ArrayNode blocks = content.putArray("blocks");
        questionReferenceBlock(blocks, "qr-1", QUESTION_ID);
        questionReferenceBlock(blocks, "qr-2", OTHER_QUESTION_ID);

        ExportDocumentResponse response = exportService.toExportDocument(
                "Lesson", content, ExportAudience.STUDENT,
                Map.of(QUESTION_ID, questionWithBlanks(), OTHER_QUESTION_ID, questionWithoutStructuredContent()));

        List<ExportLessonBlockResponse> resultBlocks =
                ((ExportDocumentResponse.LessonDocument) response).blocks();
        assertThat(resultBlocks).hasSize(2);
        assertThat(resultBlocks.get(0)).isInstanceOf(ExportLessonBlockResponse.QuestionReferenceBlock.class);
        assertThat(resultBlocks.get(1)).isInstanceOf(ExportLessonBlockResponse.QuestionReferenceBlock.class);

        // Вопрос без структурированного содержимого печатается обычным текстом.
        List<ExportInlineNodeResponse> plainNodes = inlineNodes(
                (ExportLessonBlockResponse.QuestionReferenceBlock) resultBlocks.get(1));
        assertThat(plainNodes).hasSize(1);
        assertThat(((ExportInlineNodeResponse.ExportTextInline) plainNodes.get(0)).text())
                .isEqualTo("Обычный вопрос без пропусков");
    }

    @Test
    void testUnavailableQuestionDoesNotBreakTheExport() {
        ObjectNode content = objectMapper.createObjectNode();
        ArrayNode blocks = content.putArray("blocks");
        questionReferenceBlock(blocks, "qr-1", QUESTION_ID);

        // Вопрос не разрешён (удалён или недоступен) — экспорт не падает.
        ExportDocumentResponse response = exportService.toExportDocument(
                "Lesson", content, ExportAudience.STUDENT, Map.of());

        List<ExportLessonBlockResponse> resultBlocks =
                ((ExportDocumentResponse.LessonDocument) response).blocks();
        assertThat(resultBlocks).hasSize(1);
        List<ExportInlineNodeResponse> nodes = inlineNodes(
                (ExportLessonBlockResponse.QuestionReferenceBlock) resultBlocks.get(0));
        assertThat(((ExportInlineNodeResponse.ExportTextInline) nodes.get(0)).text())
                .isEqualTo("Вопрос недоступен");
    }

    @Test
    void testLessonWithoutQuestionReferenceKeepsExistingExport() {
        ObjectNode content = objectMapper.createObjectNode();
        ArrayNode blocks = content.putArray("blocks");
        ObjectNode textBlock = blocks.addObject();
        textBlock.put("type", "TEXT");
        textBlock.put("id", "1");
        ArrayNode textChildren = textBlock.putObject("data").putArray("children");
        ObjectNode paragraph = textChildren.addObject();
        paragraph.put("type", "paragraph");
        paragraph.putArray("children").addObject().put("type", "text").put("text", "Hello");

        ExportDocumentResponse response = exportService.toExportDocument(
                "Lesson", content, ExportAudience.STUDENT, Map.of(QUESTION_ID, questionWithBlanks()));

        List<ExportLessonBlockResponse> resultBlocks =
                ((ExportDocumentResponse.LessonDocument) response).blocks();
        assertThat(resultBlocks).hasSize(1);
        assertThat(resultBlocks.get(0)).isInstanceOf(ExportLessonBlockResponse.TextBlock.class);
    }

    /* ── Задание «Соберите предложение» (SENTENCE_BUILDER) ─────────────── */

    @Test
    void testSentenceBuilderTaskKeepsWordsAndHidesTheAnswerForStudent() {
        ObjectNode content = objectMapper.createObjectNode();
        ArrayNode blocks = content.putArray("blocks");
        questionReferenceBlock(blocks, "qr-1", OTHER_QUESTION_ID);

        ExportDocumentResponse response = exportService.toExportDocument(
                "Lesson", content, ExportAudience.STUDENT, Map.of(OTHER_QUESTION_ID, sentenceBuilderQuestion()));

        ExportLessonBlockResponse.QuestionReferenceBlock block =
                (ExportLessonBlockResponse.QuestionReferenceBlock)
                        ((ExportDocumentResponse.LessonDocument) response).blocks().get(0);

        assertThat(block.questionType()).isEqualTo("SENTENCE_BUILDER");
        assertThat(block.points()).isEqualTo(10);
        // Набор слов задания печатается, каноническое предложение (ответ) — нет.
        List<ExportInlineNodeResponse> nodes = inlineNodes(block);
        assertThat(nodes).hasSize(1);
        String wordBank = ((ExportInlineNodeResponse.ExportTextInline) nodes.get(0)).text();
        assertThat(wordBank).contains("I", "get", "up", "at", "seven", "o'clock.");
        assertThat(wordBank).doesNotContain(SENTENCE_BUILDER_ANSWER);
        assertThat(block.answer()).isNull();
        // Автосгенерированное название («Вопрос 3») названием задания не является.
        assertThat(block.title()).isNull();
    }

    @Test
    void testSentenceBuilderTaskKeepsTheAnswerForTeacher() {
        ObjectNode content = objectMapper.createObjectNode();
        ArrayNode blocks = content.putArray("blocks");
        questionReferenceBlock(blocks, "qr-1", OTHER_QUESTION_ID);

        ExportDocumentResponse response = exportService.toExportDocument(
                "Lesson", content, ExportAudience.TEACHER, Map.of(OTHER_QUESTION_ID, sentenceBuilderQuestion()));

        ExportLessonBlockResponse.QuestionReferenceBlock block =
                (ExportLessonBlockResponse.QuestionReferenceBlock)
                        ((ExportDocumentResponse.LessonDocument) response).blocks().get(0);

        assertThat(block.answer()).isEqualTo(SENTENCE_BUILDER_ANSWER);
    }

    /**
     * Задание «Соберите предложение», у которого нет набора слов (публикация
     * содержимое этого типа не проверяет, поэтому пустое задание может быть
     * опубликовано): каноническое предложение — это ОТВЕТ, и в тело оно не
     * должно попадать ни в ученической, ни в учительской версии. Учителю
     * ответ возвращается отдельным полем {@code answer}.
     */
    @Test
    void testSentenceBuilderWithoutWordsDoesNotLeakTheAnswerIntoTheBody() {
        ObjectNode content = objectMapper.createObjectNode();
        ArrayNode blocks = content.putArray("blocks");
        questionReferenceBlock(blocks, "qr-1", OTHER_QUESTION_ID);

        QuestionResponse withoutWords = sentenceBuilderQuestionWithoutWords();

        ExportDocumentResponse studentResponse = exportService.toExportDocument(
                "Lesson", content, ExportAudience.STUDENT, Map.of(OTHER_QUESTION_ID, withoutWords));
        ExportLessonBlockResponse.QuestionReferenceBlock studentBlock =
                (ExportLessonBlockResponse.QuestionReferenceBlock)
                        ((ExportDocumentResponse.LessonDocument) studentResponse).blocks().get(0);

        assertThat(studentBlock.children()).isEmpty();
        assertThat(studentBlock.answer()).isNull();
        assertThat(studentResponse.toString()).doesNotContain(SENTENCE_BUILDER_ANSWER);

        ExportDocumentResponse teacherResponse = exportService.toExportDocument(
                "Lesson", content, ExportAudience.TEACHER, Map.of(OTHER_QUESTION_ID, withoutWords));
        ExportLessonBlockResponse.QuestionReferenceBlock teacherBlock =
                (ExportLessonBlockResponse.QuestionReferenceBlock)
                        ((ExportDocumentResponse.LessonDocument) teacherResponse).blocks().get(0);

        assertThat(teacherBlock.children()).isEmpty();
        assertThat(teacherBlock.answer()).isEqualTo(SENTENCE_BUILDER_ANSWER);
    }

    @Test
    void testSentenceBuilderWordOrderIsReproducible() {
        ObjectNode content = objectMapper.createObjectNode();
        ArrayNode blocks = content.putArray("blocks");
        questionReferenceBlock(blocks, "qr-1", OTHER_QUESTION_ID);

        List<String> first = wordBank(ExportAudience.STUDENT);
        List<String> second = wordBank(ExportAudience.STUDENT);

        // Повторный экспорт того же урока даёт эквивалентный результат.
        assertThat(first).isEqualTo(second);
    }

    private List<String> wordBank(ExportAudience audience) {
        ObjectNode content = objectMapper.createObjectNode();
        ArrayNode blocks = content.putArray("blocks");
        questionReferenceBlock(blocks, "qr-1", OTHER_QUESTION_ID);

        ExportDocumentResponse response = exportService.toExportDocument(
                "Lesson", content, audience, Map.of(OTHER_QUESTION_ID, sentenceBuilderQuestion()));
        ExportLessonBlockResponse.QuestionReferenceBlock block =
                (ExportLessonBlockResponse.QuestionReferenceBlock)
                        ((ExportDocumentResponse.LessonDocument) response).blocks().get(0);
        return inlineNodes(block).stream()
                .map(node -> ((ExportInlineNodeResponse.ExportTextInline) node).text())
                .toList();
    }

    /**
     * Реальный сценарий урока «Первый урок по PS»: два задания — «Заполнить
     * пропуски» и «Соберите предложение». Оба должны попасть в печать, в
     * исходном порядке; каноническое предложение задания «Соберите
     * предложение» (его ответ) — не должно появляться в ученической версии.
     */
    @Test
    void testRealLessonKeepsBothTasksInOrderWithoutTheSentenceBuilderAnswer() {
        ObjectNode content = objectMapper.createObjectNode();
        ArrayNode blocks = content.putArray("blocks");
        questionReferenceBlock(blocks, "qr-fill-gaps", QUESTION_ID);
        questionReferenceBlock(blocks, "qr-sentence", OTHER_QUESTION_ID);

        ExportDocumentResponse response = exportService.toExportDocument(
                "Первый урок по PS", content, ExportAudience.STUDENT,
                Map.of(QUESTION_ID, questionWithBlanks(), OTHER_QUESTION_ID, sentenceBuilderQuestion()));

        List<ExportLessonBlockResponse> resultBlocks =
                ((ExportDocumentResponse.LessonDocument) response).blocks();
        assertThat(resultBlocks).hasSize(2);

        // Порядок заданий в уроке сохраняется.
        ExportLessonBlockResponse.QuestionReferenceBlock fillGaps =
                (ExportLessonBlockResponse.QuestionReferenceBlock) resultBlocks.get(0);
        ExportLessonBlockResponse.QuestionReferenceBlock sentenceBuilder =
                (ExportLessonBlockResponse.QuestionReferenceBlock) resultBlocks.get(1);
        assertThat(fillGaps.questionType()).isEqualTo("INPUT");
        assertThat(sentenceBuilder.questionType()).isEqualTo("SENTENCE_BUILDER");

        // Текст задания на пропуски сохранён, места ввода — на месте.
        List<ExportInlineNodeResponse> fillGapsNodes = inlineNodes(fillGaps);
        assertThat(((ExportInlineNodeResponse.ExportTextInline) fillGapsNodes.get(0)).text())
                .isEqualTo("2 + 2 = ");
        assertThat(fillGapsNodes.get(1)).isInstanceOf(ExportInlineNodeResponse.ExportInputInline.class);

        // Лишней строки с каноническим предложением в ученической версии нет.
        String printed = resultBlocks.toString();
        assertThat(printed).doesNotContain(SENTENCE_BUILDER_ANSWER);
        assertThat(sentenceBuilder.answer()).isNull();
    }
}
