package ru.ildar.schoolpoint.education.application.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.education.application.dto.HomeworkItemResponse;
import ru.ildar.schoolpoint.education.application.dto.HomeworkResponse;
import ru.ildar.schoolpoint.education.application.mapper.HomeworkItemMapper;
import ru.ildar.schoolpoint.education.application.mapper.HomeworkMapper;
import ru.ildar.schoolpoint.education.domain.model.*;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class HomeworkQueryServiceTest {

    @Mock
    private HomeworkPersistenceService homeworkPersistenceService;
    @Mock
    private HomeworkMapper homeworkMapper;
    @Mock
    private HomeworkItemMapper homeworkItemMapper;
    @Mock
    private ru.ildar.schoolpoint.assessment.domain.AssessmentQuestionRepository questionRepository;

    private HomeworkQueryService queryService;

    private static final Long HOMEWORK_ID = 1L;

    @BeforeEach
    void setUp() {
        queryService = new HomeworkQueryService(
                homeworkPersistenceService, homeworkMapper, homeworkItemMapper, questionRepository);
    }

    private HomeworkItem exerciseItem(Long id, Activity exercise, Integer sortOrder) {
        HomeworkItem item = mock(HomeworkItem.class);
        lenient().when(item.getItemType()).thenReturn(HomeworkItemType.EXERCISE);
        lenient().when(item.getExercise()).thenReturn(exercise);
        lenient().when(item.getSortOrder()).thenReturn(sortOrder);
        lenient().when(item.getId()).thenReturn(id);
        return item;
    }

    private HomeworkItem testItem(Long id, Integer sortOrder) {
        HomeworkItem item = mock(HomeworkItem.class);
        lenient().when(item.getItemType()).thenReturn(HomeworkItemType.TEST);
        lenient().when(item.getExercise()).thenReturn(null);
        lenient().when(item.getSortOrder()).thenReturn(sortOrder);
        lenient().when(item.getId()).thenReturn(id);
        return item;
    }

    // ═══════════════════════════════════════════════════════════════════
    // EXERCISE: difficulty + points from Activity
    // ═══════════════════════════════════════════════════════════════════

    @Nested
    class ExerciseDifficultyAndPoints {

        @Test
        void exerciseActivityEasy10_responseEasy10() {
            Activity act = mock(Activity.class);
            lenient().when(act.getDifficulty()).thenReturn(ContentDifficulty.EASY);
            lenient().when(act.getBasePoints()).thenReturn(10);

            HomeworkItem item = exerciseItem(1L, act, 1);
            Homework hw = mock(Homework.class);
            when(hw.getId()).thenReturn(HOMEWORK_ID);
            when(homeworkMapper.toResponse(hw)).thenReturn(new HomeworkResponse());
            when(homeworkPersistenceService.findActiveItemsByHomeworkOrdered(HOMEWORK_ID)).thenReturn(List.of(item));
            HomeworkItemResponse mapped = new HomeworkItemResponse();
            mapped.setId(1L);
            when(homeworkItemMapper.toResponse(item)).thenReturn(mapped);

            HomeworkResponse response = queryService.toResponse(hw);

            assertThat(response.getItems()).hasSize(1);
            HomeworkItemResponse ir = response.getItems().get(0);
            assertThat(ir.getDifficulty()).isEqualTo("EASY");
            assertThat(ir.getPoints()).isEqualTo(10);
        }

        @Test
        void exerciseActivityHard25_responseHard25() {
            Activity act = mock(Activity.class);
            lenient().when(act.getDifficulty()).thenReturn(ContentDifficulty.HARD);
            lenient().when(act.getBasePoints()).thenReturn(25);

            HomeworkItem item = exerciseItem(2L, act, 1);
            Homework hw = mock(Homework.class);
            when(hw.getId()).thenReturn(HOMEWORK_ID);
            when(homeworkMapper.toResponse(hw)).thenReturn(new HomeworkResponse());
            when(homeworkPersistenceService.findActiveItemsByHomeworkOrdered(HOMEWORK_ID)).thenReturn(List.of(item));
            HomeworkItemResponse mapped = new HomeworkItemResponse();
            mapped.setId(2L);
            when(homeworkItemMapper.toResponse(item)).thenReturn(mapped);

            HomeworkResponse response = queryService.toResponse(hw);

            assertThat(response.getItems()).hasSize(1);
            HomeworkItemResponse ir = response.getItems().get(0);
            assertThat(ir.getDifficulty()).isEqualTo("HARD");
            assertThat(ir.getPoints()).isEqualTo(25);
        }

        @Test
        void exerciseActivityNullDifficultyNullBasePoints_responseNullNull() {
            Activity act = mock(Activity.class);
            lenient().when(act.getDifficulty()).thenReturn(null);
            lenient().when(act.getBasePoints()).thenReturn(null);

            HomeworkItem item = exerciseItem(3L, act, 1);
            Homework hw = mock(Homework.class);
            when(hw.getId()).thenReturn(HOMEWORK_ID);
            when(homeworkMapper.toResponse(hw)).thenReturn(new HomeworkResponse());
            when(homeworkPersistenceService.findActiveItemsByHomeworkOrdered(HOMEWORK_ID)).thenReturn(List.of(item));
            HomeworkItemResponse mapped = new HomeworkItemResponse();
            mapped.setId(3L);
            when(homeworkItemMapper.toResponse(item)).thenReturn(mapped);

            HomeworkResponse response = queryService.toResponse(hw);

            assertThat(response.getItems()).hasSize(1);
            HomeworkItemResponse ir = response.getItems().get(0);
            assertThat(ir.getDifficulty()).isNull();
            assertThat(ir.getPoints()).isNull();
        }
    }

    // ═══════════════════════════════════════════════════════════════════
    // TEST: difficulty + points always null
    // ═══════════════════════════════════════════════════════════════════

    @Nested
    class TestDifficultyAndPoints {

        @Test
        void testType_responseNullNull() {
            HomeworkItem item = testItem(4L, 1);
            Homework hw = mock(Homework.class);
            when(hw.getId()).thenReturn(HOMEWORK_ID);
            when(homeworkMapper.toResponse(hw)).thenReturn(new HomeworkResponse());
            when(homeworkPersistenceService.findActiveItemsByHomeworkOrdered(HOMEWORK_ID)).thenReturn(List.of(item));
            HomeworkItemResponse mapped = new HomeworkItemResponse();
            mapped.setId(4L);
            mapped.setType("TEST");
            when(homeworkItemMapper.toResponse(item)).thenReturn(mapped);

            HomeworkResponse response = queryService.toResponse(hw);

            assertThat(response.getItems()).hasSize(1);
            HomeworkItemResponse ir = response.getItems().get(0);
            assertThat(ir.getType()).isEqualTo("TEST");
            assertThat(ir.getDifficulty()).isNull();
            assertThat(ir.getPoints()).isNull();
        }
    }

    // ═══════════════════════════════════════════════════════════════════
    // Mixed: EXERCISE + TEST in same homework
    // ═══════════════════════════════════════════════════════════════════

    @Nested
    class MixedItems {

        @Test
        void exerciseAndTestInSameHomework() {
            Activity act = mock(Activity.class);
            lenient().when(act.getDifficulty()).thenReturn(ContentDifficulty.MEDIUM);
            lenient().when(act.getBasePoints()).thenReturn(15);

            HomeworkItem exItem = exerciseItem(5L, act, 1);
            HomeworkItem tItem = testItem(6L, 2);

            Homework hw = mock(Homework.class);
            when(hw.getId()).thenReturn(HOMEWORK_ID);
            when(homeworkMapper.toResponse(hw)).thenReturn(new HomeworkResponse());
            when(homeworkPersistenceService.findActiveItemsByHomeworkOrdered(HOMEWORK_ID))
                    .thenReturn(List.of(exItem, tItem));

            HomeworkItemResponse exMapped = new HomeworkItemResponse();
            exMapped.setId(5L);
            exMapped.setType("EXERCISE");
            when(homeworkItemMapper.toResponse(exItem)).thenReturn(exMapped);

            HomeworkItemResponse tMapped = new HomeworkItemResponse();
            tMapped.setId(6L);
            tMapped.setType("TEST");
            when(homeworkItemMapper.toResponse(tItem)).thenReturn(tMapped);

            HomeworkResponse response = queryService.toResponse(hw);

            assertThat(response.getItems()).hasSize(2);

            HomeworkItemResponse exResponse = response.getItems().get(0);
            assertThat(exResponse.getType()).isEqualTo("EXERCISE");
            assertThat(exResponse.getDifficulty()).isEqualTo("MEDIUM");
            assertThat(exResponse.getPoints()).isEqualTo(15);

            HomeworkItemResponse testResponse = response.getItems().get(1);
            assertThat(testResponse.getType()).isEqualTo("TEST");
            assertThat(testResponse.getDifficulty()).isNull();
            assertThat(testResponse.getPoints()).isNull();
        }
    }
}
