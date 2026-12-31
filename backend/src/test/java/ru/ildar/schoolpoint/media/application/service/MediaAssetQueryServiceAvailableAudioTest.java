package ru.ildar.schoolpoint.media.application.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;
import ru.ildar.schoolpoint.context.SchoolContext;
import ru.ildar.schoolpoint.education.application.port.out.ExerciseAudioDocumentPersistencePort;
import ru.ildar.schoolpoint.education.application.port.out.ExercisePersistencePort;
import ru.ildar.schoolpoint.education.application.service.LessonAccessGuard;
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;
import ru.ildar.schoolpoint.media.domain.model.AssetType;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;
import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetRepository;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("Lesson audio picker: exercise audio availability")
class MediaAssetQueryServiceAvailableAudioTest {

    private static final Long LESSON_ID = 734L;
    private static final Long USER_ID = 42L;
    private static final Long EXERCISE_ID = 107L;
    private static final String EXERCISE_AUDIO_KEY = "33333333-3333-4333-8333-333333333333";

    @Mock
    private MediaAssetRepository mediaAssetRepository;
    @Mock
    private EducationLessonRepository lessonRepository;
    @Mock
    private ExerciseAudioDocumentPersistencePort audioDocumentPort;
    @Mock
    private ExercisePersistencePort exercisePersistencePort;
    @Mock
    private SchoolContext schoolContext;
    @Mock
    private LessonAccessGuard lessonAccessGuard;

    private MediaAssetQueryService service;

    @BeforeEach
    void setUp() {
        service = new MediaAssetQueryService(
                mediaAssetRepository, lessonRepository, audioDocumentPort,
                exercisePersistencePort, schoolContext, lessonAccessGuard);
    }

    @Test
    @DisplayName("Exercise audio (sen_001.mp3) is returned for a visible exercise")
    void includesAudioFromVisibleExercise() {
        Lesson lesson = new Lesson(null, "Урок 734", 1, USER_ID);
        ReflectionTestUtils.setField(lesson, "id", LESSON_ID);
        when(lessonRepository.findByIdAndIsDeletedFalse(LESSON_ID)).thenReturn(Optional.of(lesson));
        when(mediaAssetRepository.findAvailableUploads(USER_ID, AssetType.AUDIO, null))
                .thenReturn(List.of());
        when(mediaAssetRepository.findLessonAssets(LESSON_ID, AssetType.AUDIO, null))
                .thenReturn(List.of());
        when(schoolContext.getCurrent()).thenReturn(Optional.empty());
        when(audioDocumentPort.findDistinctExerciseIdsWithActiveAudio()).thenReturn(List.of(EXERCISE_ID));
        Exercise exercise = mock(Exercise.class);
        when(exercisePersistencePort.findByIdAndSchoolIdVisible(EXERCISE_ID, null, USER_ID))
                .thenReturn(Optional.of(exercise));
        MediaAsset sen = new MediaAsset(AssetType.AUDIO, "sen_001.mp3", EXERCISE_AUDIO_KEY,
                "audio/mpeg", 1234L, "sha256", 999L);
        when(audioDocumentPort.findActiveAssetsByExerciseIds(List.of(EXERCISE_ID), AssetType.AUDIO, null))
                .thenReturn(List.of(sen));

        List<MediaAsset> result = service.findAvailableAudioForLessonPicker(USER_ID, LESSON_ID, null);

        assertThat(result).extracting(MediaAsset::getStorageKey).containsExactly(EXERCISE_AUDIO_KEY);
        assertThat(result.get(0).getEffectiveTitle()).isEqualTo("sen_001.mp3");
        verify(audioDocumentPort).findActiveAssetsByExerciseIds(List.of(EXERCISE_ID), AssetType.AUDIO, null);
    }

    @Test
    @DisplayName("Exercise audio is excluded when the exercise is not visible to the caller")
    void excludesAudioFromInvisibleExercise() {
        Lesson lesson = new Lesson(null, "Урок 734", 1, USER_ID);
        ReflectionTestUtils.setField(lesson, "id", LESSON_ID);
        when(lessonRepository.findByIdAndIsDeletedFalse(LESSON_ID)).thenReturn(Optional.of(lesson));
        when(mediaAssetRepository.findAvailableUploads(USER_ID, AssetType.AUDIO, null))
                .thenReturn(List.of());
        when(mediaAssetRepository.findLessonAssets(LESSON_ID, AssetType.AUDIO, null))
                .thenReturn(List.of());
        when(schoolContext.getCurrent()).thenReturn(Optional.empty());
        when(audioDocumentPort.findDistinctExerciseIdsWithActiveAudio()).thenReturn(List.of(EXERCISE_ID));
        when(exercisePersistencePort.findByIdAndSchoolIdVisible(EXERCISE_ID, null, USER_ID))
                .thenReturn(Optional.empty());

        List<MediaAsset> result = service.findAvailableAudioForLessonPicker(USER_ID, LESSON_ID, null);

        assertThat(result).isEmpty();
    }

    @Test
    @DisplayName("Duplicate lesson and exercise copies of the same sha256 collapse to the lesson-owned one")
    void deduplicatesBySha256PreferringLessonOwned() {
        Lesson lesson = new Lesson(null, "Урок 734", 1, USER_ID);
        ReflectionTestUtils.setField(lesson, "id", LESSON_ID);
        when(lessonRepository.findByIdAndIsDeletedFalse(LESSON_ID)).thenReturn(Optional.of(lesson));
        when(mediaAssetRepository.findAvailableUploads(USER_ID, AssetType.AUDIO, null))
                .thenReturn(List.of());
        String lessonCopyKey = "44444444-4444-4444-8444-444444444444";
        MediaAsset lessonCopy = new MediaAsset(lesson, AssetType.AUDIO, "sen_001.mp3", lessonCopyKey,
                "audio/mpeg", 1234L, "same-sha", USER_ID);
        ReflectionTestUtils.setField(lessonCopy, "id", 10L);
        when(mediaAssetRepository.findLessonAssets(LESSON_ID, AssetType.AUDIO, null))
                .thenReturn(List.of(lessonCopy));
        when(schoolContext.getCurrent()).thenReturn(Optional.empty());
        when(audioDocumentPort.findDistinctExerciseIdsWithActiveAudio()).thenReturn(List.of(EXERCISE_ID));
        Exercise exercise = mock(Exercise.class);
        when(exercisePersistencePort.findByIdAndSchoolIdVisible(EXERCISE_ID, null, USER_ID))
                .thenReturn(Optional.of(exercise));
        MediaAsset sen = new MediaAsset(AssetType.AUDIO, "sen_001.mp3", EXERCISE_AUDIO_KEY,
                "audio/mpeg", 1234L, "same-sha", 999L);
        ReflectionTestUtils.setField(sen, "id", 20L);
        when(audioDocumentPort.findActiveAssetsByExerciseIds(List.of(EXERCISE_ID), AssetType.AUDIO, null))
                .thenReturn(List.of(sen));

        List<MediaAsset> result = service.findAvailableAudioForLessonPicker(USER_ID, LESSON_ID, null);

        assertThat(result).extracting(MediaAsset::getStorageKey).containsExactly(lessonCopyKey);
    }

    @Test
    @DisplayName("Search text is normalized and forwarded to the exercise-audio query")
    void normalizesSearchForExerciseAudio() {
        Lesson lesson = new Lesson(null, "Урок 734", 1, USER_ID);
        ReflectionTestUtils.setField(lesson, "id", LESSON_ID);
        when(lessonRepository.findByIdAndIsDeletedFalse(LESSON_ID)).thenReturn(Optional.of(lesson));
        when(mediaAssetRepository.findAvailableUploads(USER_ID, AssetType.AUDIO, "%sen%"))
                .thenReturn(List.of());
        when(mediaAssetRepository.findLessonAssets(LESSON_ID, AssetType.AUDIO, "%sen%"))
                .thenReturn(List.of());
        when(schoolContext.getCurrent()).thenReturn(Optional.empty());
        when(audioDocumentPort.findDistinctExerciseIdsWithActiveAudio()).thenReturn(List.of(EXERCISE_ID));
        Exercise exercise = mock(Exercise.class);
        when(exercisePersistencePort.findByIdAndSchoolIdVisible(EXERCISE_ID, null, USER_ID))
                .thenReturn(Optional.of(exercise));
        MediaAsset sen = new MediaAsset(AssetType.AUDIO, "sen_001.mp3", EXERCISE_AUDIO_KEY,
                "audio/mpeg", 1234L, "sha256", 999L);
        when(audioDocumentPort.findActiveAssetsByExerciseIds(List.of(EXERCISE_ID), AssetType.AUDIO, "%sen%"))
                .thenReturn(List.of(sen));

        List<MediaAsset> result = service.findAvailableAudioForLessonPicker(USER_ID, LESSON_ID, "sen");

        assertThat(result).extracting(MediaAsset::getOriginalName).containsExactly("sen_001.mp3");
    }
}
