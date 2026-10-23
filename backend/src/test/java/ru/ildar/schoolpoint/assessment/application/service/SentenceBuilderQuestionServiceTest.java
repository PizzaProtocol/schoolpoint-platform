package ru.ildar.schoolpoint.assessment.application.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.assessment.application.dto.sentence.SentenceBuilderContent;
import ru.ildar.schoolpoint.assessment.application.dto.sentence.SentenceToken;
import ru.ildar.schoolpoint.assessment.application.dto.sentence.StudentSentenceBuilderQuestionResponse;
import ru.ildar.schoolpoint.assessment.domain.AnswerFeedbackMode;
import ru.ildar.schoolpoint.assessment.domain.AssessmentQuestionRepository;
import ru.ildar.schoolpoint.assessment.domain.QuestionAttemptRepository;
import ru.ildar.schoolpoint.assessment.domain.QuestionEntity;
import ru.ildar.schoolpoint.assessment.domain.QuestionType;
import ru.ildar.schoolpoint.assessment.domain.QuestionVersionEntity;
import ru.ildar.schoolpoint.assessment.domain.QuestionVersionRepository;
import ru.ildar.schoolpoint.common.auth.CurrentUserProvider;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class SentenceBuilderQuestionServiceTest {

    private static final UUID QUESTION_ID = UUID.randomUUID();
    private static final UUID VERSION_ID = UUID.randomUUID();

    private final ObjectMapper objectMapper = new ObjectMapper();
    private AssessmentQuestionRepository questionRepository;
    private QuestionAuthorizationService authorizationService;
    private SentenceBuilderQuestionService service;
    private QuestionEntity question;
    private QuestionVersionEntity version;

    private final List<SentenceToken> canonical = List.of(
            new SentenceToken("t1", "I"),
            new SentenceToken("t2", "work"),
            new SentenceToken("t3", "every"),
            new SentenceToken("t4", "day")
    );

    @BeforeEach
    void setUp() {
        questionRepository = mock(AssessmentQuestionRepository.class);
        authorizationService = mock(QuestionAuthorizationService.class);
        question = mock(QuestionEntity.class);
        version = mock(QuestionVersionEntity.class);
        service = new SentenceBuilderQuestionService(
                questionRepository,
                mock(QuestionVersionRepository.class),
                mock(QuestionAttemptRepository.class),
                objectMapper,
                mock(CurrentUserProvider.class),
                authorizationService,
                new SentenceTokenShuffler(),
                new SentenceBuilderAnswerEvaluator()
        );

        when(questionRepository.findById(QUESTION_ID)).thenReturn(Optional.of(question));
        when(question.isDeleted()).thenReturn(false);
        when(question.getPublishedVersion()).thenReturn(Optional.of(version));
        when(version.getId()).thenReturn(VERSION_ID);
        when(version.getQuestionType()).thenReturn(QuestionType.SENTENCE_BUILDER);
        when(version.getQuestionText()).thenReturn("Соберите предложение");
        when(version.getPoints()).thenReturn(1);
        when(version.getAnswerFeedbackMode()).thenReturn(AnswerFeedbackMode.IMMEDIATE);
    }

    private StudentSentenceBuilderQuestionResponse getQuestionWith(SentenceBuilderContent content) throws Exception {
        when(version.getContentJson()).thenReturn(objectMapper.writeValueAsString(content));
        return service.getStudentQuestion(QUESTION_ID);
    }

    private List<String> ids(StudentSentenceBuilderQuestionResponse response) {
        return response.tokens().stream().map(SentenceToken::id).toList();
    }

    @Test
    void returnsAuthoredPresentationOrder() throws Exception {
        StudentSentenceBuilderQuestionResponse response = getQuestionWith(
                new SentenceBuilderContent(canonical, List.of("t3", "t1", "t4", "t2")));

        assertEquals(List.of("t3", "t1", "t4", "t2"), ids(response));
        assertThat(response.tokens()).containsExactlyInAnyOrderElementsOf(canonical);
    }

    @Test
    void keepsRandomShuffleForLegacyQuestionWithoutOrder() throws Exception {
        StudentSentenceBuilderQuestionResponse response = getQuestionWith(
                new SentenceBuilderContent(canonical, null));

        assertNotEquals(canonical.stream().map(SentenceToken::id).toList(), ids(response));
        assertThat(response.tokens()).containsExactlyInAnyOrderElementsOf(canonical);
    }

    @Test
    void fallsBackToShuffleForInvalidStoredOrder() throws Exception {
        StudentSentenceBuilderQuestionResponse response = getQuestionWith(
                new SentenceBuilderContent(canonical, List.of("t1", "t2")));

        assertNotEquals(canonical.stream().map(SentenceToken::id).toList(), ids(response));
        assertThat(response.tokens()).containsExactlyInAnyOrderElementsOf(canonical);
    }

    @Test
    void oneTokenPayloadIsReturnedWithoutShuffleError() throws Exception {
        List<SentenceToken> single = List.of(new SentenceToken("t1", "Hello"));
        StudentSentenceBuilderQuestionResponse response = getQuestionWith(
                new SentenceBuilderContent(single, null));

        assertEquals(List.of("t1"), ids(response));
    }
}
