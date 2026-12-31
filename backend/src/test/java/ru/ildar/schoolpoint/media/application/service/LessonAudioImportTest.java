package ru.ildar.schoolpoint.media.application.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.test.util.ReflectionTestUtils;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.dsl.AuditDsl;
import ru.ildar.schoolpoint.context.SchoolContext;
import ru.ildar.schoolpoint.education.application.port.out.ExerciseAudioDocumentPersistencePort;
import ru.ildar.schoolpoint.education.application.port.out.ExercisePersistencePort;
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.domain.model.audio.ExerciseAudioDocumentEntity;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;
import ru.ildar.schoolpoint.media.application.dto.ImportedLessonAudioDto;
import ru.ildar.schoolpoint.media.config.MediaProperties;
import ru.ildar.schoolpoint.media.domain.model.AssetType;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;
import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetRepository;

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("Lesson audio import: copying existing exercise/lesson-less AUDIO into a lesson")
class LessonAudioImportTest {

    private static final Long LESSON_ID = 734L;
    private static final Long USER_ID = 42L;
    private static final String SOURCE_KEY = "11111111-1111-4111-8111-111111111111";

    @Mock
    private EducationLessonRepository lessonRepository;
    @Mock
    private MediaAssetRepository mediaAssetRepository;
    @Mock
    private Audit audit;
    @Mock
    private MediaStorage mediaStorage;
    @Mock
    private MediaAssetQueryService mediaAssetQueryService;
    @Mock
    private ExerciseAudioDocumentPersistencePort audioDocumentPort;
    @Mock
    private ExercisePersistencePort exercisePersistencePort;
    @Mock
    private SchoolContext schoolContext;

    private MediaUploadService service;

    @BeforeEach
    void setUp() {
        AuditDsl dsl = mock(AuditDsl.class, org.mockito.Mockito.RETURNS_SELF);
        lenient().when(audit.record()).thenReturn(dsl);
        lenient().when(schoolContext.getCurrent()).thenReturn(Optional.empty());
        service = new MediaUploadService(
                audit,
                lessonRepository,
                mediaAssetRepository,
                mediaStorage,
                new MediaProperties(),
                mediaAssetQueryService,
                audioDocumentPort,
                exercisePersistencePort,
                schoolContext);
    }

    @Test
    @DisplayName("Own lesson-less AUDIO is copied into the lesson as a new lesson-owned asset with title")
    void importsOwnExerciseAudioAndCopiesBytes() throws Exception {
        when(lessonRepository.findByIdAndIsDeletedFalse(LESSON_ID)).thenReturn(Optional.of(lesson()));
        MediaAsset source = sourceAsset(USER_ID);
        when(mediaAssetQueryService.requireAssetByStorageKeyWithLock(SOURCE_KEY)).thenReturn(source);
        when(mediaStorage.open(SOURCE_KEY))
                .thenAnswer(inv -> new ByteArrayInputStream(new byte[]{1, 2, 3, 4}));
        doConsumeOnSave();
        when(mediaAssetRepository.save(any(MediaAsset.class))).thenAnswer(inv -> inv.getArgument(0));
        stubImportedDto();

        ImportedLessonAudioDto response = service.importAudioAsset(LESSON_ID, SOURCE_KEY, "  Лекция 1  ", USER_ID);

        assertThat(response.assetType()).isEqualTo(AssetType.AUDIO);
        assertThat(response.assetUuid()).isNotEqualTo(SOURCE_KEY);
        assertThat(response.assetStorageKey()).isEqualTo(response.assetUuid());
        assertThat(response.title()).isEqualTo("Лекция 1");
        ArgumentCaptor<MediaAsset> captor = ArgumentCaptor.forClass(MediaAsset.class);
        verify(mediaAssetRepository).save(captor.capture());
        MediaAsset copy = captor.getValue();
        assertThat(copy.getLesson().getId()).isEqualTo(LESSON_ID);
        assertThat(copy.getOriginalName()).isEqualTo("sen_001.mp3");
        assertThat(copy.getEffectiveTitle()).isEqualTo("Лекция 1");
        assertThat(copy.getStorageKey()).isNotEqualTo(SOURCE_KEY);
        assertThat(copy.getLessonAudioAttached()).isTrue();
        assertThat(copy.getSourceStorageKey()).isEqualTo(SOURCE_KEY);
        verify(mediaStorage).open(SOURCE_KEY);
    }

    @Test
    @DisplayName("Shared exercise audio is importable when its exercise is visible to the caller")
    void importsSharedExerciseAudioWhenExerciseVisible() throws Exception {
        when(lessonRepository.findByIdAndIsDeletedFalse(LESSON_ID)).thenReturn(Optional.of(lesson()));
        MediaAsset source = sourceAsset(999L);
        when(mediaAssetQueryService.requireAssetByStorageKeyWithLock(SOURCE_KEY)).thenReturn(source);
        ExerciseAudioDocumentEntity reference = mock(ExerciseAudioDocumentEntity.class);
        Exercise exercise = mock(Exercise.class);
        when(exercise.getId()).thenReturn(55L);
        when(reference.getExercise()).thenReturn(exercise);
        when(audioDocumentPort.findActiveByStorageKey(SOURCE_KEY)).thenReturn(List.of(reference));
        when(exercisePersistencePort.findByIdAndSchoolIdVisible(55L, null, USER_ID))
                .thenReturn(Optional.of(exercise));
        when(mediaStorage.open(SOURCE_KEY))
                .thenAnswer(inv -> new ByteArrayInputStream(new byte[]{1, 2, 3}));
        doConsumeOnSave();
        when(mediaAssetRepository.save(any(MediaAsset.class))).thenAnswer(inv -> inv.getArgument(0));
        stubImportedDto();

        ImportedLessonAudioDto response = service.importAudioAsset(LESSON_ID, SOURCE_KEY, null, USER_ID);

        assertThat(response.assetType()).isEqualTo(AssetType.AUDIO);
        verify(exercisePersistencePort).findByIdAndSchoolIdVisible(55L, null, USER_ID);
    }

    @Test
    @DisplayName("Audio of another lesson is rejected")
    void rejectsAudioOwnedByAnotherLesson() {
        when(lessonRepository.findByIdAndIsDeletedFalse(LESSON_ID)).thenReturn(Optional.of(lesson()));
        MediaAsset source = sourceAsset(USER_ID);
        Lesson otherLesson = mock(Lesson.class);
        when(otherLesson.getId()).thenReturn(999L);
        ReflectionTestUtils.setField(source, "lesson", otherLesson);
        when(mediaAssetQueryService.requireAssetByStorageKeyWithLock(SOURCE_KEY)).thenReturn(source);

        assertThatThrownBy(() -> service.importAudioAsset(LESSON_ID, SOURCE_KEY, null, USER_ID))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    @DisplayName("Another user's lesson-less audio without visible exercise reference is rejected")
    void rejectsUnavailableAudio() {
        when(lessonRepository.findByIdAndIsDeletedFalse(LESSON_ID)).thenReturn(Optional.of(lesson()));
        MediaAsset source = sourceAsset(999L);
        when(mediaAssetQueryService.requireAssetByStorageKeyWithLock(SOURCE_KEY)).thenReturn(source);
        when(audioDocumentPort.findActiveByStorageKey(SOURCE_KEY)).thenReturn(List.of());

        assertThatThrownBy(() -> service.importAudioAsset(LESSON_ID, SOURCE_KEY, null, USER_ID))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    @DisplayName("Malformed assetStorageKey is rejected before any lookup")
    void rejectsNonUuidStorageKey() {
        assertThatThrownBy(() -> service.importAudioAsset(LESSON_ID, "sen_001.mp3", null, USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("valid UUID");
        verifyNoInteractions(mediaAssetQueryService, mediaAssetRepository, mediaStorage);
    }

    @Test
    @DisplayName("Unknown assetStorageKey → NotFoundException")
    void rejectsUnknownStorageKey() throws Exception {
        when(lessonRepository.findByIdAndIsDeletedFalse(LESSON_ID)).thenReturn(Optional.of(lesson()));
        when(mediaAssetQueryService.requireAssetByStorageKeyWithLock(SOURCE_KEY))
                .thenThrow(new NotFoundException("Media asset not found for storage key: " + SOURCE_KEY));

        assertThatThrownBy(() -> service.importAudioAsset(LESSON_ID, SOURCE_KEY, null, USER_ID))
                .isInstanceOf(NotFoundException.class)
                .hasMessageContaining(SOURCE_KEY);
        verify(mediaStorage, never()).open(anyString());
    }

    @Test
    @DisplayName("Non-AUDIO asset is rejected")
    void rejectsNonAudioAsset() throws Exception {
        when(lessonRepository.findByIdAndIsDeletedFalse(LESSON_ID)).thenReturn(Optional.of(lesson()));
        MediaAsset image = new MediaAsset(AssetType.IMAGE, "diagram.png", SOURCE_KEY,
                "image/png", 4L, "sha256", USER_ID);
        when(mediaAssetQueryService.requireAssetByStorageKeyWithLock(SOURCE_KEY)).thenReturn(image);

        assertThatThrownBy(() -> service.importAudioAsset(LESSON_ID, SOURCE_KEY, null, USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("AUDIO");
        verify(mediaStorage, never()).open(anyString());
    }

    @Test
    @DisplayName("Re-attaching audio already owned by the same lesson updates title without copying bytes")
    void reattachesOwnedLessonAudioIdempotently() throws Exception {
        Lesson target = lesson();
        when(lessonRepository.findByIdAndIsDeletedFalse(LESSON_ID)).thenReturn(Optional.of(target));
        MediaAsset owned = sourceAsset(USER_ID);
        ReflectionTestUtils.setField(owned, "lesson", target);
        owned.markLessonAudioAttached();
        when(mediaAssetQueryService.requireAssetByStorageKeyWithLock(SOURCE_KEY)).thenReturn(owned);
        when(mediaAssetRepository.save(any(MediaAsset.class))).thenAnswer(inv -> inv.getArgument(0));
        stubImportedDto();

        ImportedLessonAudioDto response =
                service.importAudioAsset(LESSON_ID, SOURCE_KEY, "Новое название", USER_ID);

        assertThat(response.assetUuid()).isEqualTo(SOURCE_KEY);
        assertThat(response.title()).isEqualTo("Новое название");
        verify(mediaStorage, never()).open(anyString());
        verify(mediaAssetRepository).save(owned);
    }

    @Test
    @DisplayName("Repeated import of the same exercise audio returns the existing lesson copy")
    void repeatedImportReusesExistingLessonCopy() throws Exception {
        Lesson target = lesson();
        when(lessonRepository.findByIdAndIsDeletedFalse(LESSON_ID)).thenReturn(Optional.of(target));
        MediaAsset source = sourceAsset(USER_ID);
        when(mediaAssetQueryService.requireAssetByStorageKeyWithLock(SOURCE_KEY)).thenReturn(source);

        String existingKey = "22222222-2222-4222-8222-222222222222";
        MediaAsset existing = new MediaAsset(target, AssetType.AUDIO, "sen_001.mp3", existingKey,
                "audio/mpeg", 4L, "sha256", USER_ID);
        existing.assignDisplayTitle("Старое название");
        existing.markLessonAudioAttached();
        when(mediaAssetRepository.findLessonOwnedAudioCopies(
                LESSON_ID, AssetType.AUDIO, SOURCE_KEY, "sha256"))
                .thenReturn(List.of(existing));
        when(mediaAssetRepository.save(any(MediaAsset.class))).thenAnswer(inv -> inv.getArgument(0));
        stubImportedDto();

        ImportedLessonAudioDto response =
                service.importAudioAsset(LESSON_ID, SOURCE_KEY, "Новое название", USER_ID);

        assertThat(response.assetUuid()).isEqualTo(existingKey);
        assertThat(response.title()).isEqualTo("Новое название");
        assertThat(existing.getSourceStorageKey()).isEqualTo(SOURCE_KEY);
        verify(mediaStorage, never()).open(anyString());
        verify(mediaAssetRepository).save(existing);
    }

    @Test
    @DisplayName("Repeated import matches legacy lesson copy by sha256 even without source reference")
    void repeatedImportMatchesLegacyCopyBySha256() throws Exception {
        Lesson target = lesson();
        when(lessonRepository.findByIdAndIsDeletedFalse(LESSON_ID)).thenReturn(Optional.of(target));
        MediaAsset source = sourceAsset(USER_ID);
        when(mediaAssetQueryService.requireAssetByStorageKeyWithLock(SOURCE_KEY)).thenReturn(source);

        String existingKey = "33333333-3333-4333-8333-333333333333";
        MediaAsset legacyCopy = new MediaAsset(target, AssetType.AUDIO, "sen_001.mp3", existingKey,
                "audio/mpeg", 4L, "sha256", USER_ID);
        legacyCopy.markLessonAudioAttached();
        when(mediaAssetRepository.findLessonOwnedAudioCopies(
                LESSON_ID, AssetType.AUDIO, SOURCE_KEY, "sha256"))
                .thenReturn(List.of(legacyCopy));
        when(mediaAssetRepository.save(any(MediaAsset.class))).thenAnswer(inv -> inv.getArgument(0));
        stubImportedDto();

        ImportedLessonAudioDto response = service.importAudioAsset(LESSON_ID, SOURCE_KEY, null, USER_ID);

        assertThat(response.assetUuid()).isEqualTo(existingKey);
        assertThat(legacyCopy.getSourceStorageKey()).isEqualTo(SOURCE_KEY);
        verify(mediaStorage, never()).open(anyString());
    }

    private void stubImportedDto() {
        when(mediaAssetQueryService.toImportedLessonAudioDto(any(MediaAsset.class))).thenAnswer(inv -> {
            MediaAsset a = inv.getArgument(0);
            return new ImportedLessonAudioDto(
                    a.getId(), LESSON_ID, a.getAssetType(), a.getOriginalName(),
                    a.getMimeType(), a.getSizeBytes(), a.getStorageKey(), a.getStorageKey(),
                    a.getEffectiveTitle(), a.getSha256(), a.getCreatedAt());
        });
    }

    private MediaAsset sourceAsset(Long createdBy) {
        return new MediaAsset(AssetType.AUDIO, "sen_001.mp3", SOURCE_KEY,
                "audio/mpeg", 4L, "sha256", createdBy);
    }

    private Lesson lesson() {
        Lesson lesson = new Lesson(null, "Урок 734", 1, USER_ID);
        ReflectionTestUtils.setField(lesson, "id", LESSON_ID);
        return lesson;
    }

    private void doConsumeOnSave() throws Exception {
        org.mockito.Mockito.doAnswer(inv -> {
            try (InputStream in = inv.getArgument(1)) {
                in.readAllBytes();
            }
            return null;
        }).when(mediaStorage).save(anyString(), any(InputStream.class));
    }
}
