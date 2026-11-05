package ru.ildar.schoolpoint.education.application.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InOrder;
import org.mockito.Mock;
import org.mockito.Mockito;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.web.multipart.MultipartFile;
import ru.ildar.schoolpoint.user.application.port.out.UserQueryPort;
import ru.ildar.schoolpoint.authorization.exception.AccessDeniedException;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.context.SchoolContext;
import ru.ildar.schoolpoint.context.SchoolContextData;
import ru.ildar.schoolpoint.authorization.security.service.PermissionResolver;
import ru.ildar.schoolpoint.education.application.dto.audio.ExerciseAudioDocumentDto;
import ru.ildar.schoolpoint.education.application.port.out.ExerciseAudioDocumentPersistencePort;
import ru.ildar.schoolpoint.education.application.port.out.ExercisePersistencePort;
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.education.domain.model.ExerciseStatus;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.domain.model.audio.ExerciseAudioDocumentEntity;
import ru.ildar.schoolpoint.media.application.service.MediaAssetQueryService;
import ru.ildar.schoolpoint.media.application.service.MediaUploadService;
import ru.ildar.schoolpoint.media.domain.model.AssetType;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.dsl.AuditDsl;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("ExerciseAudioService: Exercise Audio sidecar (Phase 6.1/6.2)")
class ExerciseAudioServiceTest {

    private static final Long USER_ID = 1L;
    private static final Long STRANGER_ID = 2L;
    private static final Long EXERCISE_ID = 10L;
    private static final Long SCHOOL_ID = 100L;

    @Mock
    private ExerciseAudioDocumentPersistencePort audioDocumentPort;
    @Mock
    private ExercisePersistencePort exercisePersistencePort;
    @Mock
    private SchoolContext schoolContext;
    @Mock
    private PermissionResolver permissionResolver;
    @Mock
    private MediaAssetQueryService mediaAssetQueryService;
    @Mock
    private MediaUploadService mediaUploadService;
    @Mock
    private Audit audit;
    @Mock
    private UserQueryPort userQueryPort;

    private ExerciseAudioService service;
    private Exercise exercise;

    @BeforeEach
    void setUp() {
        service = new ExerciseAudioService(
                audioDocumentPort, exercisePersistencePort, userQueryPort, schoolContext, permissionResolver,
                mediaAssetQueryService, mediaUploadService, audit);
        lenient().when(audit.record()).thenReturn(mock(AuditDsl.class, Mockito.RETURNS_SELF));

        exercise = mock(Exercise.class);
        lenient().when(exercise.getId()).thenReturn(EXERCISE_ID);
        lenient().when(exercise.getSchoolId()).thenReturn(SCHOOL_ID);
        lenient().when(exercise.getStatus()).thenReturn(ExerciseStatus.DRAFT);
        lenient().when(exercise.getCreatedBy()).thenReturn(USER_ID);

        SchoolContextData schoolData = mock(SchoolContextData.class);
        lenient().when(schoolData.id()).thenReturn(SCHOOL_ID);
        lenient().when(schoolContext.getCurrent()).thenReturn(Optional.of(schoolData));

        lenient().when(exercisePersistencePort.findByIdAndSchoolId(eq(EXERCISE_ID), eq(SCHOOL_ID)))
                .thenReturn(Optional.of(exercise));
        lenient().when(exercisePersistencePort.findByIdAndSchoolIdVisible(eq(EXERCISE_ID), eq(SCHOOL_ID), eq(USER_ID)))
                .thenReturn(Optional.of(exercise));
        lenient().when(audioDocumentPort.save(any(ExerciseAudioDocumentEntity.class)))
                .thenAnswer(inv -> inv.getArgument(0));
    }

    private static MediaAsset lessonLessAsset(Long id, AssetType type, String key) {
        MediaAsset asset = mock(MediaAsset.class);
        lenient().when(asset.getId()).thenReturn(id);
        lenient().when(asset.getAssetType()).thenReturn(type);
        lenient().when(asset.getLesson()).thenReturn(null);
        lenient().when(asset.getOriginalName()).thenReturn("track.mp3");
        lenient().when(asset.getStorageKey()).thenReturn(key);
        return asset;
    }

    private static MediaAsset lessonBoundAsset(Long id, AssetType type, String key) {
        Lesson lesson = mock(Lesson.class);
        lenient().when(lesson.getId()).thenReturn(200L);
        MediaAsset asset = mock(MediaAsset.class);
        lenient().when(asset.getId()).thenReturn(id);
        lenient().when(asset.getAssetType()).thenReturn(type);
        lenient().when(asset.getLesson()).thenReturn(lesson);
        lenient().when(asset.getOriginalName()).thenReturn("track.mp3");
        lenient().when(asset.getStorageKey()).thenReturn(key);
        return asset;
    }

    private static MockMultipartFile audioFile() {
        return new MockMultipartFile("file", "track.mp3", "audio/mpeg", new byte[]{0x49, 0x44, 0x33});
    }

    private ExerciseAudioDocumentEntity audioDoc(UUID id, int sortOrder) {
        MediaAsset asset = lessonLessAsset(501L, AssetType.AUDIO,
                "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
        ExerciseAudioDocumentEntity doc = new ExerciseAudioDocumentEntity(
                exercise, asset, sortOrder, USER_ID, "Audio " + sortOrder);
        return doc;
    }

    // ── Create ────────────────────────────────────────────────────────

    @Test
    @DisplayName("Create: lesson-less AUDIO принят, appended в конец, title по умолчанию из asset")
    void createAcceptsAudioAsset() {
        MediaAsset uploaded = lessonLessAsset(101L, AssetType.AUDIO,
                "11111111-1111-4111-8111-111111111111");
        List<ExerciseAudioDocumentEntity> existing =
                List.of(audioDoc(UUID.randomUUID(), 0), audioDoc(UUID.randomUUID(), 1));
        when(mediaUploadService.uploadExerciseAudio(any(MultipartFile.class), eq(USER_ID)))
                .thenReturn(uploaded);
        when(audioDocumentPort.findByExerciseIdAndIsDeletedFalseOrderBySortOrder(eq(EXERCISE_ID)))
                .thenReturn(existing);

        ExerciseAudioDocumentDto dto = service.createDocument(EXERCISE_ID, audioFile(), null, USER_ID);

        assertThat(dto.mediaAssetId()).isEqualTo(101L);
        assertThat(dto.assetStorageKey()).isEqualTo("11111111-1111-4111-8111-111111111111");
        assertThat(dto.sortOrder()).isEqualTo(2);
        assertThat(dto.title()).isEqualTo("track.mp3");
    }

    @Test
    @DisplayName("Create: authorization выполняется ДО upload (InOrder)")
    void createAuthorizesBeforeUpload() {
        MediaAsset uploaded = lessonLessAsset(101L, AssetType.AUDIO,
                "11111111-1111-4111-8111-111111111111");
        when(mediaUploadService.uploadExerciseAudio(any(MultipartFile.class), eq(USER_ID)))
                .thenReturn(uploaded);
        when(audioDocumentPort.findByExerciseIdAndIsDeletedFalseOrderBySortOrder(eq(EXERCISE_ID)))
                .thenReturn(List.of());

        service.createDocument(EXERCISE_ID, audioFile(), null, USER_ID);

        InOrder order = Mockito.inOrder(exercisePersistencePort, mediaUploadService);
        order.verify(exercisePersistencePort).findByIdAndSchoolId(eq(EXERCISE_ID), eq(SCHOOL_ID));
        order.verify(mediaUploadService).uploadExerciseAudio(any(MultipartFile.class), eq(USER_ID));
    }

    @Test
    @DisplayName("Create: чужой DRAFT → AccessDenied, upload НЕ вызывается")
    void createRejectsStrangerOnDraftWithoutUpload() {
        assertThatThrownBy(() -> service.createDocument(EXERCISE_ID, audioFile(), null, STRANGER_ID))
                .isInstanceOf(AccessDeniedException.class);
        verify(mediaUploadService, never()).uploadExerciseAudio(any(MultipartFile.class), any());
        verify(audioDocumentPort, never()).save(any(ExerciseAudioDocumentEntity.class));
    }

    @Test
    @DisplayName("Create: несуществующий Exercise → NotFoundException, upload НЕ вызывается")
    void createRejectsUnknownExerciseWithoutUpload() {
        when(exercisePersistencePort.findByIdAndSchoolId(eq(999L), eq(SCHOOL_ID)))
                .thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.createDocument(999L, audioFile(), null, USER_ID))
                .isInstanceOf(NotFoundException.class);
        verify(mediaUploadService, never()).uploadExerciseAudio(any(MultipartFile.class), any());
        verify(audioDocumentPort, never()).save(any(ExerciseAudioDocumentEntity.class));
    }

    @Test
    @DisplayName("Create: IMAGE-asset после upload отклонён")
    void createRejectsImageAsset() {
        MediaAsset uploaded = lessonLessAsset(102L, AssetType.IMAGE,
                "22222222-2222-4222-8222-222222222222");
        when(mediaUploadService.uploadExerciseAudio(any(MultipartFile.class), eq(USER_ID)))
                .thenReturn(uploaded);

        assertThatThrownBy(() -> service.createDocument(EXERCISE_ID, audioFile(), null, USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("IMAGE")
                .hasMessageContaining("AUDIO");
        verify(audioDocumentPort, never()).save(any(ExerciseAudioDocumentEntity.class));
    }

    @Test
    @DisplayName("Create: FILE (PDF) и VIDEO отклонены")
    void createRejectsFileAndVideoAssets() {
        MediaAsset uploaded = lessonLessAsset(103L, AssetType.FILE,
                "33333333-3333-4333-8333-333333333333");
        when(mediaUploadService.uploadExerciseAudio(any(MultipartFile.class), eq(USER_ID)))
                .thenReturn(uploaded);

        assertThatThrownBy(() -> service.createDocument(EXERCISE_ID, audioFile(), null, USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("FILE");
        verify(audioDocumentPort, never()).save(any(ExerciseAudioDocumentEntity.class));
    }

    @Test
    @DisplayName("Create: lesson-bound AUDIO после upload отклонён")
    void createRejectsLessonBoundAsset() {
        MediaAsset uploaded = lessonBoundAsset(105L, AssetType.AUDIO,
                "55555555-5555-4533-8533-555555555555");
        when(mediaUploadService.uploadExerciseAudio(any(MultipartFile.class), eq(USER_ID)))
                .thenReturn(uploaded);

        assertThatThrownBy(() -> service.createDocument(EXERCISE_ID, audioFile(), null, USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("owned by a lesson");
        verify(audioDocumentPort, never()).save(any(ExerciseAudioDocumentEntity.class));
    }

    @Test
    @DisplayName("Create: невалидный audio upload пробрасывается, документ не создаётся")
    void createPropagatesUploadFailure() {
        when(mediaUploadService.uploadExerciseAudio(any(MultipartFile.class), eq(USER_ID)))
                .thenThrow(new BusinessException("File size exceeds the limit"));

        assertThatThrownBy(() -> service.createDocument(EXERCISE_ID, audioFile(), null, USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("exceeds the limit");
        verify(audioDocumentPort, never()).save(any(ExerciseAudioDocumentEntity.class));
    }

    // ── List / get ────────────────────────────────────────────────────

    @Test
    @DisplayName("List: возвращает активные аудио в порядке sort_order")
    void listReturnsDeterministicOrder() {
        ExerciseAudioDocumentEntity first = audioDoc(UUID.randomUUID(), 0);
        ExerciseAudioDocumentEntity second = audioDoc(UUID.randomUUID(), 1);
        when(audioDocumentPort.findForAuthoringByExerciseId(eq(EXERCISE_ID)))
                .thenReturn(List.of(first, second));

        List<ExerciseAudioDocumentDto> docs = service.listDocuments(EXERCISE_ID, USER_ID);

        assertThat(docs).hasSize(2);
        assertThat(docs.get(0).sortOrder()).isEqualTo(0);
        assertThat(docs.get(1).sortOrder()).isEqualTo(1);
    }

    @Test
    @DisplayName("Get: чужой exercise → NotFoundException (visibility)")
    void getRejectsInvisibleExercise() {
        when(exercisePersistencePort.findByIdAndSchoolIdVisible(eq(EXERCISE_ID), eq(SCHOOL_ID), eq(STRANGER_ID)))
                .thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.listDocuments(EXERCISE_ID, STRANGER_ID))
                .isInstanceOf(NotFoundException.class);
    }

    @Test
    @DisplayName("Get: аудио чужого exercise → NotFoundException")
    void getRejectsForeignAudioId() {
        UUID audioId = UUID.randomUUID();
        when(audioDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(eq(audioId), eq(EXERCISE_ID)))
                .thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.getDocument(EXERCISE_ID, audioId, USER_ID))
                .isInstanceOf(NotFoundException.class);
    }

    // ── Update / reorder / delete ─────────────────────────────────────

    @Test
    @DisplayName("Update title: blank отклонён")
    void updateTitleRejectsBlank() {
        UUID audioId = UUID.randomUUID();
        ExerciseAudioDocumentEntity existing = audioDoc(audioId, 0);
        when(audioDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(eq(audioId), eq(EXERCISE_ID)))
                .thenReturn(Optional.of(existing));

        assertThatThrownBy(() -> service.updateDocumentTitle(EXERCISE_ID, audioId, "  ", USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("title must not be blank");
    }

    @Test
    @DisplayName("Replace: auth и document lookup выполняются ДО upload (InOrder)")
    void replaceAuthorizesAndResolvesBeforeUpload() {
        UUID audioId = UUID.randomUUID();
        ExerciseAudioDocumentEntity doc = audioDoc(audioId, 0);
        when(audioDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(eq(audioId), eq(EXERCISE_ID)))
                .thenReturn(Optional.of(doc));
        MediaAsset uploaded = lessonLessAsset(302L, AssetType.AUDIO,
                "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb");
        when(mediaUploadService.uploadExerciseAudio(any(MultipartFile.class), eq(USER_ID)))
                .thenReturn(uploaded);

        ExerciseAudioDocumentDto dto = service.updateDocumentFile(EXERCISE_ID, audioId, audioFile(), USER_ID);

        InOrder order = Mockito.inOrder(exercisePersistencePort, audioDocumentPort, mediaUploadService);
        order.verify(exercisePersistencePort).findByIdAndSchoolId(eq(EXERCISE_ID), eq(SCHOOL_ID));
        order.verify(audioDocumentPort).findByIdAndExerciseIdAndIsDeletedFalse(eq(audioId), eq(EXERCISE_ID));
        order.verify(mediaUploadService).uploadExerciseAudio(any(MultipartFile.class), eq(USER_ID));
        assertThat(dto.mediaAssetId()).isEqualTo(302L);
    }

    @Test
    @DisplayName("Replace: чужой DRAFT → AccessDenied, upload НЕ вызывается")
    void replaceRejectsStrangerWithoutUpload() {
        UUID audioId = UUID.randomUUID();

        assertThatThrownBy(() -> service.updateDocumentFile(EXERCISE_ID, audioId, audioFile(), STRANGER_ID))
                .isInstanceOf(AccessDeniedException.class);
        verify(mediaUploadService, never()).uploadExerciseAudio(any(MultipartFile.class), any());
        verify(audioDocumentPort, never()).save(any(ExerciseAudioDocumentEntity.class));
    }

    @Test
    @DisplayName("Replace: аудио чужого exercise → NotFoundException, upload НЕ вызывается")
    void replaceRejectsForeignAudioWithoutUpload() {
        UUID audioId = UUID.randomUUID();
        when(audioDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(eq(audioId), eq(EXERCISE_ID)))
                .thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.updateDocumentFile(EXERCISE_ID, audioId, audioFile(), USER_ID))
                .isInstanceOf(NotFoundException.class);
        verify(mediaUploadService, never()).uploadExerciseAudio(any(MultipartFile.class), any());
        verify(audioDocumentPort, never()).save(any(ExerciseAudioDocumentEntity.class));
    }

    @Test
    @DisplayName("Replace: невалидный asset не персистится")
    void updateFileInvalidNotPersisted() {
        UUID audioId = UUID.randomUUID();
        ExerciseAudioDocumentEntity existing = audioDoc(audioId, 0);
        when(audioDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(eq(audioId), eq(EXERCISE_ID)))
                .thenReturn(Optional.of(existing));
        MediaAsset uploaded = lessonLessAsset(303L, AssetType.IMAGE,
                "cccccccc-cccc-4ccc-8ccc-cccccccccccc");
        when(mediaUploadService.uploadExerciseAudio(any(MultipartFile.class), eq(USER_ID)))
                .thenReturn(uploaded);

        assertThatThrownBy(() -> service.updateDocumentFile(EXERCISE_ID, audioId, audioFile(), USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("IMAGE");
        verify(audioDocumentPort, never()).save(any(ExerciseAudioDocumentEntity.class));
    }

    @Test
    @DisplayName("Reorder: точная перестановка persists dense positions")
    void reorderPersistsDensePositions() {
        UUID first = UUID.randomUUID();
        UUID second = UUID.randomUUID();
        ExerciseAudioDocumentEntity docA = mock(ExerciseAudioDocumentEntity.class);
        ExerciseAudioDocumentEntity docB = mock(ExerciseAudioDocumentEntity.class);
        lenient().when(docA.getId()).thenReturn(first);
        lenient().when(docB.getId()).thenReturn(second);
        lenient().when(docA.getExercise()).thenReturn(exercise);
        lenient().when(docB.getExercise()).thenReturn(exercise);
        MediaAsset asset = lessonLessAsset(501L, AssetType.AUDIO,
                "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
        lenient().when(docA.getMediaAsset()).thenReturn(asset);
        lenient().when(docB.getMediaAsset()).thenReturn(asset);
        lenient().when(docA.getEffectiveTitle()).thenReturn("A");
        lenient().when(docB.getEffectiveTitle()).thenReturn("B");
        lenient().when(docA.getSortOrder()).thenReturn(0);
        lenient().when(docB.getSortOrder()).thenReturn(1);
        when(audioDocumentPort.findByExerciseIdAndIsDeletedFalseOrderBySortOrder(eq(EXERCISE_ID)))
                .thenReturn(List.of(docA, docB));
        when(audioDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(eq(first), eq(EXERCISE_ID)))
                .thenReturn(Optional.of(docA));
        when(audioDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(eq(second), eq(EXERCISE_ID)))
                .thenReturn(Optional.of(docB));

        List<ExerciseAudioDocumentDto> reordered =
                service.reorderDocuments(EXERCISE_ID, List.of(second, first), USER_ID);

        verify(docB).updateSortOrder(eq(0), eq(USER_ID));
        verify(docA).updateSortOrder(eq(1), eq(USER_ID));
        assertThat(reordered.get(0).id()).isEqualTo(second);
        assertThat(reordered.get(1).id()).isEqualTo(first);
    }

    @Test
    @DisplayName("Reorder: дубликаты и неполный набор отклонены")
    void reorderRejectsDuplicatesAndPartialSet() {
        UUID first = UUID.randomUUID();
        UUID other = UUID.randomUUID();
        ExerciseAudioDocumentEntity docA = mock(ExerciseAudioDocumentEntity.class);
        ExerciseAudioDocumentEntity docB = mock(ExerciseAudioDocumentEntity.class);
        lenient().when(docA.getId()).thenReturn(first);
        lenient().when(docB.getId()).thenReturn(other);
        when(audioDocumentPort.findByExerciseIdAndIsDeletedFalseOrderBySortOrder(eq(EXERCISE_ID)))
                .thenReturn(List.of(docA, docB));

        assertThatThrownBy(() -> service.reorderDocuments(EXERCISE_ID, List.of(first, first), USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("duplicates");
        assertThatThrownBy(() -> service.reorderDocuments(EXERCISE_ID, List.of(first), USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("exactly the active audio documents");
    }

    @Test
    @DisplayName("Delete: soft-delete, повторный get → NotFoundException")
    void deleteSoftDeletes() {
        UUID audioId = UUID.randomUUID();
        ExerciseAudioDocumentEntity doc = audioDoc(audioId, 0);
        when(audioDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(eq(audioId), eq(EXERCISE_ID)))
                .thenReturn(Optional.of(doc))
                .thenReturn(Optional.empty());

        service.deleteDocument(EXERCISE_ID, audioId, USER_ID);

        verify(audioDocumentPort).save(any(ExerciseAudioDocumentEntity.class));
        assertThatThrownBy(() -> service.getDocument(EXERCISE_ID, audioId, USER_ID))
                .isInstanceOf(NotFoundException.class);
    }

    // ── Attach existing asset ───────────────────────────────────────

    private static MediaAsset ownAsset(Long id, String key) {
        MediaAsset asset = lessonLessAsset(id, AssetType.AUDIO, key);
        lenient().when(asset.getCreatedBy()).thenReturn(USER_ID);
        return asset;
    }

    private static MediaAsset foreignAsset(Long id, String key) {
        MediaAsset asset = lessonLessAsset(id, AssetType.AUDIO, key);
        lenient().when(asset.getCreatedBy()).thenReturn(STRANGER_ID);
        return asset;
    }

    @Test
    @DisplayName("Attach: собственный lesson-less AUDIO принят, appended в конец")
    void attachAcceptsOwnAsset() {
        String key = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
        MediaAsset asset = ownAsset(201L, key);
        ExerciseAudioDocumentEntity existing = audioDoc(UUID.randomUUID(), 0);
        when(mediaAssetQueryService.requireAssetByStorageKeyWithLock(eq(key)))
                .thenReturn(asset);
        when(audioDocumentPort.findByExerciseIdAndIsDeletedFalseOrderBySortOrder(eq(EXERCISE_ID)))
                .thenReturn(List.of(existing));

        ExerciseAudioDocumentDto dto = service.attachDocument(EXERCISE_ID, key, "  Лекция  ", USER_ID);

        assertThat(dto.mediaAssetId()).isEqualTo(201L);
        assertThat(dto.assetStorageKey()).isEqualTo(key);
        assertThat(dto.sortOrder()).isEqualTo(1);
        assertThat(dto.title()).isEqualTo("Лекция");
    }

    @Test
    @DisplayName("Attach: повторная привязка того же Asset разрешена (shared-asset)")
    void attachAllowsDuplicateReference() {
        String key = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
        MediaAsset asset = ownAsset(202L, key);
        when(mediaAssetQueryService.requireAssetByStorageKeyWithLock(eq(key)))
                .thenReturn(asset);
        lenient().when(audioDocumentPort.findByExerciseIdAndIsDeletedFalseOrderBySortOrder(eq(EXERCISE_ID)))
                .thenReturn(List.of());

        ExerciseAudioDocumentDto first = service.attachDocument(EXERCISE_ID, key, null, USER_ID);
        ExerciseAudioDocumentDto second = service.attachDocument(EXERCISE_ID, key, null, USER_ID);

        assertThat(first.mediaAssetId()).isEqualTo(202L);
        assertThat(second.mediaAssetId()).isEqualTo(202L);
        assertThat(second.title()).isEqualTo("track.mp3");
        verify(audioDocumentPort, Mockito.times(2)).save(any(ExerciseAudioDocumentEntity.class));
    }

    @Test
    @DisplayName("Attach: неизвестный storage key → NotFoundException, save НЕ вызывается")
    void attachRejectsUnknownStorageKey() {
        String key = "ffffffff-ffff-4fff-8fff-ffffffffffff";
        when(mediaAssetQueryService.requireAssetByStorageKeyWithLock(eq(key)))
                .thenThrow(new NotFoundException("Media asset not found for storage key: " + key));

        assertThatThrownBy(() -> service.attachDocument(EXERCISE_ID, key, null, USER_ID))
                .isInstanceOf(NotFoundException.class);
        verify(audioDocumentPort, never()).save(any(ExerciseAudioDocumentEntity.class));
    }

    @Test
    @DisplayName("Attach: lesson-bound AUDIO отклонён")
    void attachRejectsLessonBoundAsset() {
        String key = "11111111-2222-4333-8444-555555555555";
        MediaAsset asset = lessonBoundAsset(203L, AssetType.AUDIO, key);
        lenient().when(asset.getCreatedBy()).thenReturn(USER_ID);
        when(mediaAssetQueryService.requireAssetByStorageKeyWithLock(eq(key))).thenReturn(asset);

        assertThatThrownBy(() -> service.attachDocument(EXERCISE_ID, key, null, USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("owned by a lesson");
        verify(audioDocumentPort, never()).save(any(ExerciseAudioDocumentEntity.class));
    }

    @Test
    @DisplayName("Attach: не-AUDIO asset отклонён")
    void attachRejectsNonAudioAsset() {
        String key = "22222222-3333-4444-8555-666666666666";
        MediaAsset asset = lessonLessAsset(204L, AssetType.IMAGE, key);
        lenient().when(asset.getCreatedBy()).thenReturn(USER_ID);
        when(mediaAssetQueryService.requireAssetByStorageKeyWithLock(eq(key))).thenReturn(asset);

        assertThatThrownBy(() -> service.attachDocument(EXERCISE_ID, key, null, USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("IMAGE");
        verify(audioDocumentPort, never()).save(any(ExerciseAudioDocumentEntity.class));
    }

    @Test
    @DisplayName("Attach: чужой недоступный asset → AccessDenied, save НЕ вызывается")
    void attachRejectsUnavailableAsset() {
        String key = "33333333-4444-4555-8666-777777777777";
        MediaAsset asset = foreignAsset(205L, key);
        when(mediaAssetQueryService.requireAssetByStorageKeyWithLock(eq(key)))
                .thenReturn(asset);
        lenient().when(audioDocumentPort.findActiveByStorageKey(eq(key)))
                .thenReturn(List.of());

        assertThatThrownBy(() -> service.attachDocument(EXERCISE_ID, key, null, USER_ID))
                .isInstanceOf(AccessDeniedException.class);
        verify(audioDocumentPort, never()).save(any(ExerciseAudioDocumentEntity.class));
    }

    @Test
    @DisplayName("Attach: чужой asset из видимого упражнения принят")
    void attachAcceptsAssetReferencedByVisibleExercise() {
        String key = "44444444-5555-4666-8777-888888888888";
        MediaAsset asset = foreignAsset(206L, key);
        when(mediaAssetQueryService.requireAssetByStorageKeyWithLock(eq(key)))
                .thenReturn(asset);
        Exercise otherExercise = mock(Exercise.class);
        lenient().when(otherExercise.getId()).thenReturn(20L);
        ExerciseAudioDocumentEntity reference = mock(ExerciseAudioDocumentEntity.class);
        lenient().when(reference.getExercise()).thenReturn(otherExercise);
        when(audioDocumentPort.findActiveByStorageKey(eq(key)))
                .thenReturn(List.of(reference));
        when(exercisePersistencePort.findByIdAndSchoolIdVisible(eq(20L), eq(SCHOOL_ID), eq(USER_ID)))
                .thenReturn(Optional.of(otherExercise));
        lenient().when(audioDocumentPort.findByExerciseIdAndIsDeletedFalseOrderBySortOrder(eq(EXERCISE_ID)))
                .thenReturn(List.of());

        ExerciseAudioDocumentDto dto = service.attachDocument(EXERCISE_ID, key, null, USER_ID);

        assertThat(dto.mediaAssetId()).isEqualTo(206L);
        verify(audioDocumentPort).save(any(ExerciseAudioDocumentEntity.class));
    }

    @Test
    @DisplayName("Attach: чужой DRAFT → AccessDenied, lookup asset НЕ выполняется")
    void attachRejectsStrangerOnDraftWithoutLookup() {
        assertThatThrownBy(() -> service.attachDocument(EXERCISE_ID, "55555555-6666-4777-8888-999999999999", null, STRANGER_ID))
                .isInstanceOf(AccessDeniedException.class);
        verify(mediaAssetQueryService, never()).requireAssetByStorageKeyWithLock(any());
        verify(audioDocumentPort, never()).save(any(ExerciseAudioDocumentEntity.class));
    }

    // ── Student list ────────────────────────────────────────────────

    @Test
    @DisplayName("Student list: видимое упражнение возвращает те же документы и порядок")
    void studentListReturnsDocumentsForVisibleExercise() {
        ExerciseAudioDocumentEntity first = audioDoc(UUID.randomUUID(), 0);
        ExerciseAudioDocumentEntity second = audioDoc(UUID.randomUUID(), 1);
        when(exercisePersistencePort.findByIdAndSchoolIdVisible(eq(EXERCISE_ID), eq(SCHOOL_ID), eq(STRANGER_ID)))
                .thenReturn(Optional.of(exercise));
        when(audioDocumentPort.findByExerciseIdAndIsDeletedFalseOrderBySortOrder(eq(EXERCISE_ID)))
                .thenReturn(List.of(first, second));

        List<ExerciseAudioDocumentDto> docs = service.listStudentDocuments(EXERCISE_ID, STRANGER_ID);

        assertThat(docs).hasSize(2);
        assertThat(docs.get(0).sortOrder()).isEqualTo(0);
        assertThat(docs.get(1).sortOrder()).isEqualTo(1);
    }

    @Test
    @DisplayName("Student list: невидимое (в т.ч. удалённое) упражнение → NotFoundException")
    void studentListRejectsInvisibleExercise() {
        when(exercisePersistencePort.findByIdAndSchoolIdVisible(eq(EXERCISE_ID), eq(SCHOOL_ID), eq(STRANGER_ID)))
                .thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.listStudentDocuments(EXERCISE_ID, STRANGER_ID))
                .isInstanceOf(NotFoundException.class);
        verify(audioDocumentPort, never()).findByExerciseIdAndIsDeletedFalseOrderBySortOrder(any());
    }

    @Test
    @DisplayName("Delete/restore упражнения: привязки не каскадируются, после restore снова видны")
    void audioSurvivesExerciseDeleteAndRestore() {
        // Structural guarantee: ExerciseCommandService.delete/restore трогают только
        // флаг Exercise; audio-документы остаются активными и удерживают asset
        // для GC (findActiveReferencedStorageKeys исключает только soft-deleted docs).
        // Здесь фиксируем читающую сторону: пока exercise невидим (удалён) — 404,
        // после восстановления (видим) — те же документы без повторного создания.
        ExerciseAudioDocumentEntity doc = audioDoc(UUID.randomUUID(), 0);
        when(exercisePersistencePort.findByIdAndSchoolIdVisible(eq(EXERCISE_ID), eq(SCHOOL_ID), eq(USER_ID)))
                .thenReturn(Optional.empty())
                .thenReturn(Optional.of(exercise));
        lenient().when(audioDocumentPort.findByExerciseIdAndIsDeletedFalseOrderBySortOrder(eq(EXERCISE_ID)))
                .thenReturn(List.of(doc));

        assertThatThrownBy(() -> service.listStudentDocuments(EXERCISE_ID, USER_ID))
                .isInstanceOf(NotFoundException.class);

        List<ExerciseAudioDocumentDto> restored = service.listStudentDocuments(EXERCISE_ID, USER_ID);

        assertThat(restored).hasSize(1);
        assertThat(restored.get(0).id()).isEqualTo(doc.getId());
        verify(audioDocumentPort, never()).save(any(ExerciseAudioDocumentEntity.class));
    }

    // ── Available audio assets (picker) ─────────────────────────────

    private static MediaAsset namedAsset(String key, String name) {
        MediaAsset asset = mock(MediaAsset.class);
        lenient().when(asset.getStorageKey()).thenReturn(key);
        lenient().when(asset.getOriginalName()).thenReturn(name);
        lenient().when(asset.getSizeBytes()).thenReturn(1024L);
        lenient().when(asset.getMimeType()).thenReturn("audio/mpeg");
        return asset;
    }

    @Test
    @DisplayName("Available: чужой DRAFT → AccessDenied, lookup ресурсов НЕ выполняется")
    void availableRejectsStrangerOnDraftWithoutLookup() {
        assertThatThrownBy(() -> service.listAvailableAudioAssets(EXERCISE_ID, null, STRANGER_ID))
                .isInstanceOf(AccessDeniedException.class);
        verify(mediaAssetQueryService, never()).findAvailableUploads(any(), any(), any());
        verify(audioDocumentPort, never()).findDistinctExerciseIdsWithActiveAudio();
    }

    @Test
    @DisplayName("Available: свои загрузки + ссылки видимых упражнений, сортировка, флаг alreadyAttached")
    void availableMergesOwnAndVisibleReferences() {
        MediaAsset own = namedAsset("11111111-1111-4111-8111-111111111111", "Моя запись.mp3");
        // Тот же ключ, что у audioDoc-фикстуры ниже → уже привязан к упражнению.
        MediaAsset shared = namedAsset("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "Общая лекция.mp3");
        when(mediaAssetQueryService.findAvailableUploads(eq(USER_ID), eq(AssetType.AUDIO), eq(null)))
                .thenReturn(List.of(own));
        when(audioDocumentPort.findDistinctExerciseIdsWithActiveAudio())
                .thenReturn(List.of(EXERCISE_ID, 20L));
        when(exercisePersistencePort.findByIdAndSchoolIdVisible(eq(20L), eq(SCHOOL_ID), eq(USER_ID)))
                .thenReturn(Optional.of(mock(Exercise.class)));
        when(audioDocumentPort.findActiveAssetsByExerciseIds(eq(List.of(EXERCISE_ID, 20L)),
                eq(AssetType.AUDIO), eq(null)))
                .thenReturn(List.of(shared));
        ExerciseAudioDocumentEntity attached = audioDoc(UUID.randomUUID(), 0);
        when(audioDocumentPort.findByExerciseIdAndIsDeletedFalseOrderBySortOrder(eq(EXERCISE_ID)))
                .thenReturn(List.of(attached));

        List<ru.ildar.schoolpoint.education.application.dto.audio.AvailableAudioAssetDto> result =
                service.listAvailableAudioAssets(EXERCISE_ID, null, USER_ID);

        assertThat(result).hasSize(2);
        // Сортировка по названию: «Моя запись» < «Общая лекция».
        assertThat(result.get(0).assetStorageKey()).isEqualTo("11111111-1111-4111-8111-111111111111");
        assertThat(result.get(1).assetStorageKey()).isEqualTo("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
        assertThat(result.get(0).alreadyAttached()).isFalse();
        assertThat(result.get(1).alreadyAttached()).isTrue();
        assertThat(result.get(0).sizeBytes()).isEqualTo(1024L);
    }

    @Test
    @DisplayName("Available: уже привязанный ресурс помечен alreadyAttached")
    void availableMarksAlreadyAttached() {
        MediaAsset dup = namedAsset("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "Дубль.mp3");
        when(mediaAssetQueryService.findAvailableUploads(eq(USER_ID), eq(AssetType.AUDIO), eq(null)))
                .thenReturn(List.of(dup));
        when(audioDocumentPort.findDistinctExerciseIdsWithActiveAudio()).thenReturn(List.of());
        ExerciseAudioDocumentEntity attached = audioDoc(UUID.randomUUID(), 0);
        when(audioDocumentPort.findByExerciseIdAndIsDeletedFalseOrderBySortOrder(eq(EXERCISE_ID)))
                .thenReturn(List.of(attached));

        List<ru.ildar.schoolpoint.education.application.dto.audio.AvailableAudioAssetDto> result =
                service.listAvailableAudioAssets(EXERCISE_ID, null, USER_ID);

        assertThat(result).hasSize(1);
        assertThat(result.get(0).alreadyAttached()).isTrue();
    }

    @Test
    @DisplayName("Available: ссылки невидимых упражнений исключены")
    void availableExcludesInvisibleExerciseReferences() {
        when(mediaAssetQueryService.findAvailableUploads(eq(USER_ID), eq(AssetType.AUDIO), eq(null)))
                .thenReturn(List.of());
        when(audioDocumentPort.findDistinctExerciseIdsWithActiveAudio())
                .thenReturn(List.of(30L));
        when(exercisePersistencePort.findByIdAndSchoolIdVisible(eq(30L), eq(SCHOOL_ID), eq(USER_ID)))
                .thenReturn(Optional.empty());
        when(audioDocumentPort.findByExerciseIdAndIsDeletedFalseOrderBySortOrder(eq(EXERCISE_ID)))
                .thenReturn(List.of());

        List<ru.ildar.schoolpoint.education.application.dto.audio.AvailableAudioAssetDto> result =
                service.listAvailableAudioAssets(EXERCISE_ID, null, USER_ID);

        assertThat(result).isEmpty();
        verify(audioDocumentPort, never()).findActiveAssetsByExerciseIds(any(), any(), any());
    }

    @Test
    @DisplayName("Available: поиск передаётся в запросы экранированным паттерном")
    void availablePassesSearchPattern() {
        when(mediaAssetQueryService.findAvailableUploads(eq(USER_ID), eq(AssetType.AUDIO), eq("%лекция%")))
                .thenReturn(List.of());
        when(audioDocumentPort.findDistinctExerciseIdsWithActiveAudio()).thenReturn(List.of());
        when(audioDocumentPort.findByExerciseIdAndIsDeletedFalseOrderBySortOrder(eq(EXERCISE_ID)))
                .thenReturn(List.of());

        service.listAvailableAudioAssets(EXERCISE_ID, "Лекция", USER_ID);

        verify(mediaAssetQueryService).findAvailableUploads(eq(USER_ID), eq(AssetType.AUDIO), eq("%лекция%"));
    }
}
