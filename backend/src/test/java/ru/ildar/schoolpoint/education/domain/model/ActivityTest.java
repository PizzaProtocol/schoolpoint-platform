package ru.ildar.schoolpoint.education.domain.model;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@DisplayName("Activity: basePoints validation & difficulty setter")
class ActivityTest {

    private static final Long USER_ID = 1L;

    private Activity activity() {
        return new Activity(null, "ACT-000001", "Title", "Desc", ActivityType.TASK, 1, USER_ID);
    }

    @Test
    @DisplayName("basePoints = null допустим для legacy Activity")
    void basePointsNullAccepted() {
        Activity act = activity();
        act.setBasePoints(null);
        assertThat(act.getBasePoints()).isNull();
    }

    @Test
    @DisplayName("basePoints > 0 принимается")
    void basePointsPositiveAccepted() {
        Activity act = activity();
        act.setBasePoints(10);
        assertThat(act.getBasePoints()).isEqualTo(10);
    }

    @Test
    @DisplayName("basePoints = 0 выбрасывает IllegalArgumentException")
    void basePointsZeroRejected() {
        assertThatThrownBy(() -> activity().setBasePoints(0))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("basePoints must be positive");
    }

    @Test
    @DisplayName("basePoints < 0 выбрасывает IllegalArgumentException")
    void basePointsNegativeRejected() {
        assertThatThrownBy(() -> activity().setBasePoints(-5))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("basePoints must be positive");
    }

    @Test
    @DisplayName("difficulty можно установить: EASY, MEDIUM, HARD")
    void difficultySettersAcceptAllValues() {
        Activity act = activity();

        act.setDifficulty(ContentDifficulty.EASY);
        assertThat(act.getDifficulty()).isEqualTo(ContentDifficulty.EASY);

        act.setDifficulty(ContentDifficulty.MEDIUM);
        assertThat(act.getDifficulty()).isEqualTo(ContentDifficulty.MEDIUM);

        act.setDifficulty(ContentDifficulty.HARD);
        assertThat(act.getDifficulty()).isEqualTo(ContentDifficulty.HARD);
    }

    @Test
    @DisplayName("setDifficulty(null) допустим для legacy Activity")
    void difficultyNullAccepted() {
        Activity act = activity();
        act.setDifficulty(ContentDifficulty.HARD);
        act.setDifficulty(null);
        assertThat(act.getDifficulty()).isNull();
    }
}
