package ru.ildar.schoolpoint.education.application.service;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputContentElement;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputQuestionContent;
import ru.ildar.schoolpoint.education.application.dto.export.ExportAudience;
import ru.ildar.schoolpoint.education.application.dto.export.ExportBlockChildResponse;
import ru.ildar.schoolpoint.education.application.dto.export.ExportInlineNodeResponse;

@DisplayName("Question YOUTUBE export placeholder")
class ExportContentMapperYoutubeTest {

    private static final ObjectMapper MAPPER = new ObjectMapper();

    @Test
    @DisplayName("YOUTUBE element maps to safe youtube inline node (no iframe) with url/videoId/title")
    void youtubeElementMapsToSafePlaceholder() throws Exception {
        JsonNode data = MAPPER.readTree("""
                {"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                 "videoId": "dQw4w9WgXcQ", "title": "Учебное видео",
                 "aspectRatio": "16:9", "controls": true, "allowFullscreen": true}
                """);
        InputQuestionContent content = new InputQuestionContent(
                List.of(
                        new InputContentElement("TEXT", "Видео: ", null, null),
                        new InputContentElement("YOUTUBE", null, null, null, data)),
                List.of());

        List<ExportBlockChildResponse> children =
                ExportContentMapper.mapInputContent(content, ExportAudience.STUDENT);

        assertThat(children).hasSize(1);
        ExportBlockChildResponse.ParagraphBlockChild paragraph =
                (ExportBlockChildResponse.ParagraphBlockChild) children.get(0);
        assertThat(paragraph.children()).hasSize(2);
        assertThat(paragraph.children().get(1))
                .isInstanceOf(ExportInlineNodeResponse.ExportYoutubeInline.class);
        ExportInlineNodeResponse.ExportYoutubeInline youtube =
                (ExportInlineNodeResponse.ExportYoutubeInline) paragraph.children().get(1);
        assertThat(youtube.type()).isEqualTo("youtube");
        assertThat(youtube.url()).isEqualTo("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
        assertThat(youtube.videoId()).isEqualTo("dQw4w9WgXcQ");
        assertThat(youtube.title()).isEqualTo("Учебное видео");
    }
}
