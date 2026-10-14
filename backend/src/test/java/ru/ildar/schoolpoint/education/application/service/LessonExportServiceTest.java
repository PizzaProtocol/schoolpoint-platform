package ru.ildar.schoolpoint.education.application.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import ru.ildar.schoolpoint.education.application.dto.export.ExportAudience;
import ru.ildar.schoolpoint.education.application.dto.export.ExportBlockChildResponse;
import ru.ildar.schoolpoint.education.application.dto.export.ExportDocumentResponse;
import ru.ildar.schoolpoint.education.application.dto.export.ExportInlineNodeResponse;
import ru.ildar.schoolpoint.education.application.dto.export.ExportLessonBlockResponse;

import java.util.List;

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
    @ValueSource(strings = {"ACTIVITY_REFERENCE", "QUESTION_REFERENCE", "DRAWING", "AUDIO", "PDF", "EPUB"})
    void testUnsupportedBlocksThrowException(String blockType) {
        ObjectNode content = objectMapper.createObjectNode();
        ArrayNode blocks = content.putArray("blocks");
        ObjectNode block = blocks.addObject();
        block.put("type", blockType);
        block.put("id", "1");

        assertThatThrownBy(() -> exportService.toExportDocument("Lesson", content, ExportAudience.TEACHER))
                .isInstanceOf(UnsupportedOperationException.class)
                .hasMessageContaining("Block type not yet supported for PDF export");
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
}
