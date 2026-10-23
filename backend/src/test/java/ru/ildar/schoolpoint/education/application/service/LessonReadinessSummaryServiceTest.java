package ru.ildar.schoolpoint.education.application.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.education.application.dto.LessonReadinessSummaryResponse;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.domain.model.LessonAuthorReadiness;
import ru.ildar.schoolpoint.education.domain.model.LessonReadinessRequirement;
import ru.ildar.schoolpoint.education.infrastructure.repository.LessonDocumentRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonAuthorReadinessRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonReadinessRepository;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/**
 * Unit tests for the list readiness summary batch aggregation.
 *
 * <p>Verifies the {@code readinessSummary} contract without duplicating the
 * single-lesson {@code LessonReadinessService} semantics tests:
 * defaults, independence of {@code systemReady}/{@code authorReady},
 * and O(1) batch queries. Source of actual is QUESTION_REFERENCE blocks in the
 * active draft lesson document (ADR-017) — never Activity rows.
 */
@ExtendWith(MockitoExtension.class)
@DisplayName("LessonReadinessSummaryService: batch readinessSummary for lists")
class LessonReadinessSummaryServiceTest {

    @Mock
    private EducationLessonReadinessRepository readinessRepository;
    @Mock
    private EducationLessonAuthorReadinessRepository authorReadinessRepository;
    @Mock
    private LessonDocumentRepository lessonDocumentRepository;

    private LessonReadinessSummaryService service;

    private static final Long USER_ID = 1L;

    @BeforeEach
    void setUp() {
        service = new LessonReadinessSummaryService(
                readinessRepository, authorReadinessRepository, lessonDocumentRepository);
    }

    private static Lesson lessonWithId(Long id) {
        Lesson lesson = mock(Lesson.class);
        lenient().when(lesson.getId()).thenReturn(id);
        return lesson;
    }

    private static ru.ildar.schoolpoint.education.domain.model.LessonDocument draft(
            Long lessonId, int questionReferenceCount) {
        com.fasterxml.jackson.databind.ObjectMapper mapper = new com.fasterxml.jackson.databind.ObjectMapper();
        com.fasterxml.jackson.databind.node.ArrayNode blocks = mapper.createArrayNode();
        for (int i = 0; i < questionReferenceCount; i++) {
            com.fasterxml.jackson.databind.node.ObjectNode block = mapper.createObjectNode();
            block.put("type", "QUESTION_REFERENCE");
            blocks.add(block);
        }
        com.fasterxml.jackson.databind.node.ObjectNode content = mapper.createObjectNode();
        content.put("schemaVersion", 1);
        content.set("blocks", blocks);
        ru.ildar.schoolpoint.education.domain.model.Lesson lesson = mock(
                ru.ildar.schoolpoint.education.domain.model.Lesson.class);
        lenient().when(lesson.getId()).thenReturn(lessonId);
        ru.ildar.schoolpoint.education.domain.model.LessonDocument doc =
                mock(ru.ildar.schoolpoint.education.domain.model.LessonDocument.class);
        lenient().when(doc.getContent()).thenReturn(content);
        lenient().when(doc.getLesson()).thenReturn(lesson);
        return doc;
    }

    @SafeVarargs
    private static List<ru.ildar.schoolpoint.education.domain.model.LessonDocument> drafts(
            ru.ildar.schoolpoint.education.domain.model.LessonDocument... docs) {
        return List.of(docs);
    }

    private void stubEmptyBatch() {
        when(lessonDocumentRepository.findActiveDraftsByLessonIds(anyList()))
                .thenReturn(List.of());
        when(readinessRepository.findByLessonIdInAndIsDeletedFalse(anyList()))
                .thenReturn(List.of());
        when(authorReadinessRepository.findByLessonIdInAndIsDeletedFalse(anyList()))
                .thenReturn(List.of());
    }

    @Test
    @DisplayName("Case A: required=0, actual=0 -> systemReady=true, authorReady=false")
    void caseA_defaultsSatisfied() {
        stubEmptyBatch();

        Map<Long, LessonReadinessSummaryResponse> result = service.summariesFor(List.of(10L));

        LessonReadinessSummaryResponse summary = result.get(10L);
        assertThat(summary.getRequired()).isEqualTo(0);
        assertThat(summary.getActual()).isEqualTo(0);
        assertThat(summary.getSystemReady()).isTrue();
        assertThat(summary.getAuthorReady()).isFalse();
    }

    @Test
    @DisplayName("Case B: required=3, actual=0 -> systemReady=false")
    void caseB_requirementNotMet() {
        Lesson lesson = lessonWithId(11L);
        when(lessonDocumentRepository.findActiveDraftsByLessonIds(anyList()))
                .thenReturn(List.of());
        when(readinessRepository.findByLessonIdInAndIsDeletedFalse(anyList()))
                .thenReturn(List.of(new LessonReadinessRequirement(lesson, 3, USER_ID)));
        when(authorReadinessRepository.findByLessonIdInAndIsDeletedFalse(anyList()))
                .thenReturn(List.of());

        Map<Long, LessonReadinessSummaryResponse> result = service.summariesFor(List.of(11L));

        LessonReadinessSummaryResponse summary = result.get(11L);
        assertThat(summary.getRequired()).isEqualTo(3);
        assertThat(summary.getActual()).isEqualTo(0);
        assertThat(summary.getSystemReady()).isFalse();
        assertThat(summary.getAuthorReady()).isFalse();
    }

    @Test
    @DisplayName("actual=2 below required=3 -> systemReady=false (boundary below)")
    void belowThresholdNotReady() {
        Lesson lesson = lessonWithId(12L);
        var docs12 = drafts(draft(12L, 2));
        when(lessonDocumentRepository.findActiveDraftsByLessonIds(anyList()))
                .thenReturn(docs12);
        when(readinessRepository.findByLessonIdInAndIsDeletedFalse(anyList()))
                .thenReturn(List.of(new LessonReadinessRequirement(lesson, 3, USER_ID)));
        when(authorReadinessRepository.findByLessonIdInAndIsDeletedFalse(anyList()))
                .thenReturn(List.of());

        LessonReadinessSummaryResponse summary = service.summariesFor(List.of(12L)).get(12L);

        assertThat(summary.getRequired()).isEqualTo(3);
        assertThat(summary.getActual()).isEqualTo(2);
        assertThat(summary.getSystemReady()).isFalse();
    }

    @Test
    @DisplayName("Case C: required=3, actual=3 -> systemReady=true, authorReady=false")
    void caseC_exactThresholdSatisfied() {
        Lesson lesson = lessonWithId(13L);
        var docs13 = drafts(draft(13L, 3));
        when(lessonDocumentRepository.findActiveDraftsByLessonIds(anyList()))
                .thenReturn(docs13);
        when(readinessRepository.findByLessonIdInAndIsDeletedFalse(anyList()))
                .thenReturn(List.of(new LessonReadinessRequirement(lesson, 3, USER_ID)));
        when(authorReadinessRepository.findByLessonIdInAndIsDeletedFalse(anyList()))
                .thenReturn(List.of());

        LessonReadinessSummaryResponse summary = service.summariesFor(List.of(13L)).get(13L);

        assertThat(summary.getRequired()).isEqualTo(3);
        assertThat(summary.getActual()).isEqualTo(3);
        assertThat(summary.getSystemReady()).isTrue();
        assertThat(summary.getAuthorReady()).isFalse();
    }

    @Test
    @DisplayName("Case E: required=3, actual=5, confirmed -> both true")
    void caseE_aboveThresholdAndConfirmed() {
        Lesson lesson = lessonWithId(14L);
        LessonAuthorReadiness author = new LessonAuthorReadiness(lesson, USER_ID);
        author.confirm(USER_ID);
        var docs14 = drafts(draft(14L, 5));
        when(lessonDocumentRepository.findActiveDraftsByLessonIds(anyList()))
                .thenReturn(docs14);
        when(readinessRepository.findByLessonIdInAndIsDeletedFalse(anyList()))
                .thenReturn(List.of(new LessonReadinessRequirement(lesson, 3, USER_ID)));
        when(authorReadinessRepository.findByLessonIdInAndIsDeletedFalse(anyList()))
                .thenReturn(List.of(author));

        LessonReadinessSummaryResponse summary = service.summariesFor(List.of(14L)).get(14L);

        assertThat(summary.getRequired()).isEqualTo(3);
        assertThat(summary.getActual()).isEqualTo(5);
        assertThat(summary.getSystemReady()).isTrue();
        assertThat(summary.getAuthorReady()).isTrue();
    }

    @Test
    @DisplayName("Case D: authorReady=true preserved when systemReady=false (no coupling)")
    void caseD_authorReadyIndependentOfSystemReady() {
        Lesson lesson = lessonWithId(15L);
        LessonAuthorReadiness author = new LessonAuthorReadiness(lesson, USER_ID);
        author.confirm(USER_ID);
        var docs15 = drafts(draft(15L, 2));
        when(lessonDocumentRepository.findActiveDraftsByLessonIds(anyList()))
                .thenReturn(docs15);
        when(readinessRepository.findByLessonIdInAndIsDeletedFalse(anyList()))
                .thenReturn(List.of(new LessonReadinessRequirement(lesson, 3, USER_ID)));
        when(authorReadinessRepository.findByLessonIdInAndIsDeletedFalse(anyList()))
                .thenReturn(List.of(author));

        LessonReadinessSummaryResponse summary = service.summariesFor(List.of(15L)).get(15L);

        assertThat(summary.getSystemReady()).isFalse();
        assertThat(summary.getAuthorReady()).isTrue();
    }

    @Test
    @DisplayName("missing requirement row reads as required=0 (lazy default)")
    void missingRequirementRowMeansZero() {
        var docs16 = drafts(draft(16L, 1));
        when(lessonDocumentRepository.findActiveDraftsByLessonIds(anyList()))
                .thenReturn(docs16);
        when(readinessRepository.findByLessonIdInAndIsDeletedFalse(anyList()))
                .thenReturn(List.of());
        when(authorReadinessRepository.findByLessonIdInAndIsDeletedFalse(anyList()))
                .thenReturn(List.of());

        LessonReadinessSummaryResponse summary = service.summariesFor(List.of(16L)).get(16L);

        assertThat(summary.getRequired()).isEqualTo(0);
        assertThat(summary.getActual()).isEqualTo(1);
        assertThat(summary.getSystemReady()).isTrue();
    }

    @Test
    @DisplayName("unconfirmed author row reads as authorReady=false")
    void unconfirmedRowMeansNotReady() {
        Lesson lesson = lessonWithId(17L);
        LessonAuthorReadiness author = new LessonAuthorReadiness(lesson, USER_ID);
        when(lessonDocumentRepository.findActiveDraftsByLessonIds(anyList()))
                .thenReturn(List.of());
        when(readinessRepository.findByLessonIdInAndIsDeletedFalse(anyList()))
                .thenReturn(List.of());
        when(authorReadinessRepository.findByLessonIdInAndIsDeletedFalse(anyList()))
                .thenReturn(List.of(author));

        LessonReadinessSummaryResponse summary = service.summariesFor(List.of(17L)).get(17L);

        assertThat(summary.getAuthorReady()).isFalse();
    }

    @Test
    @DisplayName("several lessons: exactly one query per source (no N+1, no per-lesson calls)")
    void severalLessonsBatchWise() {
        Lesson lessonA = lessonWithId(21L);
        Lesson lessonB = lessonWithId(22L);
        Lesson lessonC = lessonWithId(23L);
        LessonAuthorReadiness authorB = new LessonAuthorReadiness(lessonB, USER_ID);
        authorB.confirm(USER_ID);
        var docs21 = drafts(draft(21L, 3), draft(23L, 5));
        when(lessonDocumentRepository.findActiveDraftsByLessonIds(anyList()))
                .thenReturn(docs21);
        when(readinessRepository.findByLessonIdInAndIsDeletedFalse(anyList()))
                .thenReturn(List.of(
                        new LessonReadinessRequirement(lessonA, 3, USER_ID),
                        new LessonReadinessRequirement(lessonB, 3, USER_ID),
                        new LessonReadinessRequirement(lessonC, 3, USER_ID)));
        when(authorReadinessRepository.findByLessonIdInAndIsDeletedFalse(anyList()))
                .thenReturn(List.of(authorB));

        Map<Long, LessonReadinessSummaryResponse> result =
                service.summariesFor(List.of(21L, 22L, 23L));

        assertThat(result).hasSize(3);
        assertThat(result.get(21L).getSystemReady()).isTrue();
        assertThat(result.get(21L).getAuthorReady()).isFalse();
        assertThat(result.get(22L).getSystemReady()).isFalse();
        assertThat(result.get(22L).getAuthorReady()).isTrue();
        assertThat(result.get(23L).getSystemReady()).isTrue();

        verify(lessonDocumentRepository, times(1)).findActiveDraftsByLessonIds(anyList());
        verify(readinessRepository, times(1)).findByLessonIdInAndIsDeletedFalse(anyList());
        verify(authorReadinessRepository, times(1)).findByLessonIdInAndIsDeletedFalse(anyList());
        verify(lessonDocumentRepository, times(1)).findActiveDraftsByLessonIds(anyList());
    }

    @Test
    @DisplayName("empty lesson list: no repository queries")
    void emptyListNoQueries() {
        Map<Long, LessonReadinessSummaryResponse> result = service.summariesFor(List.of());

        assertThat(result).isEmpty();
        verifyNoInteractions(lessonDocumentRepository);
        verifyNoInteractions(readinessRepository);
        verifyNoInteractions(authorReadinessRepository);
    }
}
