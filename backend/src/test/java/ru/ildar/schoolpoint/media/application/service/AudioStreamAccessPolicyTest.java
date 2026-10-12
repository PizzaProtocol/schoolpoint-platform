package ru.ildar.schoolpoint.media.application.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.context.SchoolContext;
import ru.ildar.schoolpoint.context.SchoolContextData;
import ru.ildar.schoolpoint.education.application.port.out.ExerciseAudioDocumentPersistencePort;
import ru.ildar.schoolpoint.education.application.port.out.ExercisePersistencePort;
import ru.ildar.schoolpoint.education.application.service.LessonAccessGuard;
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.domain.model.audio.ExerciseAudioDocumentEntity;
import ru.ildar.schoolpoint.media.domain.model.AssetType;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("AudioStreamAccessPolicy: авторизация AUDIO-стриминга (Phase 2)")
class AudioStreamAccessPolicyTest {

    private static final String STORAGE_KEY = "audio-uuid";
    private static final Long LESSON_ID = 100L;
    private static final Long TOPIC_ID = 10L;
    private static final Long OWNER_ID = 1L;
    private static final Long STRANGER_ID = 2L;

    @Mock
    private MediaAssetQueryService mediaAssetQueryService;
    @Mock
    private LessonAccessGuard lessonAccessGuard;
    @Mock
    private ExerciseAudioDocumentPersistencePort exerciseAudioDocumentPort;
    @Mock
    private ExercisePersistencePort exercisePersistencePort;
    @Mock
    private SchoolContext schoolContext;

    private AudioStreamAccessPolicy policy;

    @BeforeEach
    void setUp() {
        policy = new AudioStreamAccessPolicy(mediaAssetQueryService, lessonAccessGuard,
                exerciseAudioDocumentPort, exercisePersistencePort, schoolContext);
    }

    @Test
    @DisplayName("AUDIO своего урока + readable → доступ разрешён")
    void allowsOwnedReadableAudio() {
        MediaAsset asset = audioAsset(LESSON_ID, TOPIC_ID, false);
        when(mediaAssetQueryService.requireAssetByStorageKey(STORAGE_KEY)).thenReturn(asset);
        when(lessonAccessGuard.requireLessonReadable(LESSON_ID, TOPIC_ID, OWNER_ID))
                .thenReturn(asset.getLesson());

        MediaAsset result = policy.requireStreamableAudio(STORAGE_KEY, OWNER_ID);

        assertThat(result).isEqualTo(asset);
        verify(mediaAssetQueryService).requireAssetByStorageKey(STORAGE_KEY);
    }

    @Test
    @DisplayName("Неизвестный UUID → NotFound (знание ключа не даёт доступа)")
    void unknownKeyThrowsNotFound() {
        when(mediaAssetQueryService.requireAssetByStorageKey(STORAGE_KEY))
                .thenThrow(new NotFoundException("Media asset not found"));

        assertThatThrownBy(() -> policy.requireStreamableAudio(STORAGE_KEY, OWNER_ID))
                .isInstanceOf(NotFoundException.class);
    }

    @Test
    @DisplayName("IMAGE через stream-политику → AccessDenied (download-семантика untouched)")
    void rejectsNonAudioAsset() {
        MediaAsset image = assetOfType(AssetType.IMAGE, LESSON_ID, TOPIC_ID, false);
        when(mediaAssetQueryService.requireAssetByStorageKey(STORAGE_KEY)).thenReturn(image);

        assertThatThrownBy(() -> policy.requireStreamableAudio(STORAGE_KEY, OWNER_ID))
                .isInstanceOf(AccessDeniedException.class)
                .hasMessageContaining("not a streamable audio asset");
    }

    @Test
    @DisplayName("VIDEO через stream-политику → AccessDenied")
    void rejectsVideoAsset() {
        MediaAsset video = assetOfType(AssetType.VIDEO, LESSON_ID, TOPIC_ID, false);
        when(mediaAssetQueryService.requireAssetByStorageKey(STORAGE_KEY)).thenReturn(video);

        assertThatThrownBy(() -> policy.requireStreamableAudio(STORAGE_KEY, OWNER_ID))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    @DisplayName("Reusable AUDIO без урока и без exercise-ссылки → AccessDenied (deny-by-default)")
    void rejectsLessonLessReusableAudio() {
        MediaAsset reusable = new MediaAsset(AssetType.AUDIO, "shared.mp3", STORAGE_KEY,
                "audio/mpeg", 100L, "sha", OWNER_ID);
        when(mediaAssetQueryService.requireAssetByStorageKey(STORAGE_KEY)).thenReturn(reusable);
        when(exerciseAudioDocumentPort.findActiveByStorageKey(STORAGE_KEY)).thenReturn(List.of());

        assertThatThrownBy(() -> policy.requireStreamableAudio(STORAGE_KEY, OWNER_ID))
                .isInstanceOf(AccessDeniedException.class)
                .hasMessageContaining("no accessible exercise audio reference");
    }

    @Test
    @DisplayName("Чужой урок (guard denial) → AccessDenied пробрасывается")
    void propagatesGuardDenial() {
        MediaAsset asset = audioAsset(LESSON_ID, TOPIC_ID, false);
        when(mediaAssetQueryService.requireAssetByStorageKey(STORAGE_KEY)).thenReturn(asset);
        when(lessonAccessGuard.requireLessonReadable(LESSON_ID, TOPIC_ID, STRANGER_ID))
                .thenThrow(new AccessDeniedException("no access"));

        assertThatThrownBy(() -> policy.requireStreamableAudio(STORAGE_KEY, STRANGER_ID))
                .isInstanceOf(AccessDeniedException.class)
                .hasMessageContaining("no access");
    }

    @Test
    @DisplayName("Архивный урок → AccessDenied")
    void rejectsArchivedLesson() {
        MediaAsset asset = audioAsset(LESSON_ID, TOPIC_ID, true);
        when(mediaAssetQueryService.requireAssetByStorageKey(STORAGE_KEY)).thenReturn(asset);
        when(lessonAccessGuard.requireLessonReadable(LESSON_ID, TOPIC_ID, OWNER_ID))
                .thenReturn(asset.getLesson());

        assertThatThrownBy(() -> policy.requireStreamableAudio(STORAGE_KEY, OWNER_ID))
                .isInstanceOf(AccessDeniedException.class)
                .hasMessageContaining("archived");
    }

    // ── Exercise branch (Phase 6.1) ────────────────────────────────────

    @Test
    @DisplayName("Exercise AUDIO: активная ссылка + видимый Exercise → доступ разрешён")
    void allowsVisibleExerciseAudio() {
        MediaAsset reusable = new MediaAsset(AssetType.AUDIO, "track.mp3", STORAGE_KEY,
                "audio/mpeg", 100L, "sha", OWNER_ID);
        ExerciseAudioDocumentEntity reference = mock(ExerciseAudioDocumentEntity.class);
        Exercise exercise = mock(Exercise.class);
        lenient().when(exercise.getId()).thenReturn(10L);
        lenient().when(reference.getExercise()).thenReturn(exercise);
        SchoolContextData schoolData = mock(SchoolContextData.class);
        lenient().when(schoolData.id()).thenReturn(100L);
        when(mediaAssetQueryService.requireAssetByStorageKey(STORAGE_KEY)).thenReturn(reusable);
        when(exerciseAudioDocumentPort.findActiveByStorageKey(STORAGE_KEY))
                .thenReturn(List.of(reference));
        when(schoolContext.getCurrent()).thenReturn(Optional.of(schoolData));
        when(exercisePersistencePort.findByIdAndSchoolIdVisible(10L, 100L, OWNER_ID))
                .thenReturn(Optional.of(exercise));

        MediaAsset result = policy.requireStreamableAudio(STORAGE_KEY, OWNER_ID);

        assertThat(result).isEqualTo(reusable);
    }

    @Test
    @DisplayName("Exercise AUDIO: ссылка есть, но Exercise невидим → AccessDenied")
    void rejectsInvisibleExerciseAudio() {
        MediaAsset reusable = new MediaAsset(AssetType.AUDIO, "track.mp3", STORAGE_KEY,
                "audio/mpeg", 100L, "sha", OWNER_ID);
        ExerciseAudioDocumentEntity reference = mock(ExerciseAudioDocumentEntity.class);
        Exercise exercise = mock(Exercise.class);
        lenient().when(exercise.getId()).thenReturn(10L);
        lenient().when(reference.getExercise()).thenReturn(exercise);
        when(mediaAssetQueryService.requireAssetByStorageKey(STORAGE_KEY)).thenReturn(reusable);
        when(exerciseAudioDocumentPort.findActiveByStorageKey(STORAGE_KEY))
                .thenReturn(List.of(reference));
        when(schoolContext.getCurrent()).thenReturn(Optional.empty());
        when(exercisePersistencePort.findByIdAndSchoolIdVisible(10L, null, STRANGER_ID))
                .thenReturn(Optional.empty());

        assertThatThrownBy(() -> policy.requireStreamableAudio(STORAGE_KEY, STRANGER_ID))
                .isInstanceOf(AccessDeniedException.class)
                .hasMessageContaining("no accessible exercise audio reference");
    }

    @Test
    @DisplayName("Exercise AUDIO: удалённый аудио-документ ссылкой не считается → AccessDenied")
    void rejectsDeletedExerciseAudioReference() {
        MediaAsset reusable = new MediaAsset(AssetType.AUDIO, "track.mp3", STORAGE_KEY,
                "audio/mpeg", 100L, "sha", OWNER_ID);
        when(mediaAssetQueryService.requireAssetByStorageKey(STORAGE_KEY)).thenReturn(reusable);
        when(exerciseAudioDocumentPort.findActiveByStorageKey(STORAGE_KEY)).thenReturn(List.of());

        assertThatThrownBy(() -> policy.requireStreamableAudio(STORAGE_KEY, OWNER_ID))
                .isInstanceOf(AccessDeniedException.class)
                .hasMessageContaining("no accessible exercise audio reference");
    }

    // ── Helpers ──────────────────────────────────────────────────────────

    private static MediaAsset audioAsset(Long lessonId, Long topicId, boolean archived) {
        return assetOfType(AssetType.AUDIO, lessonId, topicId, archived);
    }

    private static MediaAsset assetOfType(AssetType type, Long lessonId, Long topicId, boolean archived) {
        Lesson lesson = mock(Lesson.class);
        Topic topic = mock(Topic.class);
        lenient().when(lesson.getId()).thenReturn(lessonId);
        lenient().when(lesson.getTopic()).thenReturn(topic);
        lenient().when(topic.getId()).thenReturn(topicId);
        lenient().when(lesson.isArchived()).thenReturn(archived);
        String mime = type == AssetType.AUDIO ? "audio/mpeg" : "application/octet-stream";
        return new MediaAsset(lesson, type, "file", STORAGE_KEY, mime, 100L, "sha", OWNER_ID);
    }
}
