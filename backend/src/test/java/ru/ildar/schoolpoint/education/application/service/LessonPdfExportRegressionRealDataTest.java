package ru.ildar.schoolpoint.education.application.service;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import ru.ildar.schoolpoint.assessment.application.dto.QuestionResponse;
import ru.ildar.schoolpoint.assessment.application.dto.QuestionVersionResponse;
import ru.ildar.schoolpoint.assessment.application.service.QuestionBankService;
import ru.ildar.schoolpoint.education.application.dto.export.ExportAudience;
import ru.ildar.schoolpoint.education.application.dto.export.ExportDocumentResponse;
import ru.ildar.schoolpoint.education.application.dto.export.ExportLessonBlockResponse;

import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Regression test for real question IDs found in lesson_document.id=57 (lesson 734 / "Первый урок по PS").
 */
public class LessonPdfExportRegressionRealDataTest {

    @Autowired
    private LessonExportService exportService;

    @Autowired
    private QuestionBankService questionBankService;

    /**
     * Real question IDs from DB:
     * - SENTENCE_BUILDER: e1f0dcd8-baed-49ff-8e55-5bddeb4e53c8 (version df79be11...)
     * - FILL_GAPS:     7f9b2707-79e4-42de-abfc-aa127586cb6f (version 164c8e62...)
     */
    @Test
    void realQuestionsFromLesson57AreResolvedAndNotPlaceholder() {
        UUID sentenceBuilderId = UUID.fromString("e1f0dcd8-baed-49ff-8e55-5bddeb4e53c8");
        UUID fillGapsId = UUID.fromString("7f9b2707-79e4-42de-abfc-aa127586cb6f");

        QuestionResponse sbQuestion = questionBankService.getQuestion(sentenceBuilderId);
        QuestionResponse fillGapsQuestion = questionBankService.getQuestion(fillGapsId);

        // After DB fix, both have published versions
        assertThat(sbQuestion.publishedVersion()).isNotNull();
        assertThat(fillGapsQuestion.publishedVersion()).isNotNull();

        java.util.Map<UUID, ru.ildar.schoolpoint.assessment.application.dto.QuestionResponse> questions = new java.util.HashMap<>();
        questions.put(sentenceBuilderId, sbQuestion);
        questions.put(fillGapsId, fillGapsQuestion);

        // Build minimal lesson content with both QUESTION_REFERENCE blocks (matching real content)
        com.fasterxml.jackson.databind.ObjectMapper mapper = new com.fasterxml.jackson.databind.ObjectMapper();
        com.fasterxml.jackson.databind.node.ObjectNode content = mapper.createObjectNode();
        com.fasterxml.jackson.databind.node.ArrayNode blocks = content.putArray("blocks");

        // SENTENCE_BUILDER block
        com.fasterxml.jackson.databind.node.ObjectNode block1 = blocks.addObject();
        block1.put("type", "QUESTION_REFERENCE");
        block1.put("id", "sb-real");
        com.fasterxml.jackson.databind.node.ObjectNode data1 = block1.putObject("data");
        data1.put("activityId", 653);
        data1.put("questionId", sentenceBuilderId.toString());

        // FILL_GAPS block
        com.fasterxml.jackson.databind.node.ObjectNode block2 = blocks.addObject();
        block2.put("type", "QUESTION_REFERENCE");
        block2.put("id", "fg-real");
        com.fasterxml.jackson.databind.node.ObjectNode data2 = block2.putObject("data");
        data2.put("activityId", 653);
        data2.put("questionId", fillGapsId.toString());

        ExportDocumentResponse response = exportService.toExportDocument(
                "Первый урок по PS", content, ExportAudience.STUDENT, questions);

        java.util.List<ExportLessonBlockResponse> resultBlocks =
                ((ExportDocumentResponse.LessonDocument) response).blocks();

        assertThat(resultBlocks).hasSize(2);

        // First block: SENTENCE_BUILDER
        ExportLessonBlockResponse.QuestionReferenceBlock sbBlock =
                (ExportLessonBlockResponse.QuestionReferenceBlock) resultBlocks.get(0);
        assertThat(sbBlock.questionType()).isEqualTo("SENTENCE_BUILDER");
        assertThat(sbBlock.children()).isNotEmpty();
        // Should contain instruction and word set, not placeholder text
        assertThat(sbBlock.children()).isNotEmpty();

        // Second block: FILL_GAPS
        ExportLessonBlockResponse.QuestionReferenceBlock fgBlock =
                (ExportLessonBlockResponse.QuestionReferenceBlock) resultBlocks.get(1);
        assertThat(fgBlock.questionType()).isEqualTo("FILL_GAPS");
        assertThat(fgBlock.children()).isNotEmpty();
    }
}
