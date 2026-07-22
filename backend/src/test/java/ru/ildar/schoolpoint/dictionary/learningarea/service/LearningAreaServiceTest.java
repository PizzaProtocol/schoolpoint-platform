package ru.ildar.schoolpoint.dictionary.learningarea.service;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.EmptyResultDataAccessException;
import org.springframework.test.util.ReflectionTestUtils;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.dictionary.educationsystem.entity.EducationSystemEntity;
import ru.ildar.schoolpoint.dictionary.learningarea.dto.LearningAreaCreateRequest;
import ru.ildar.schoolpoint.dictionary.learningarea.dto.LearningAreaUpdateRequest;
import ru.ildar.schoolpoint.dictionary.learningarea.dto.PatchLearningAreaRequest;
import ru.ildar.schoolpoint.dictionary.learningarea.entity.LearningAreaEntity;
import ru.ildar.schoolpoint.dictionary.learningarea.repository.LearningAreaRepository;
import ru.ildar.schoolpoint.i18n.service.TranslationService;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.willThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

@ExtendWith(MockitoExtension.class)
class LearningAreaServiceTest {

    private static final Long EXISTING_ID = 1L;
    private static final String VALID_CODE = "stem";
    private static final String VALID_NAME = "STEM";
    private static final Integer VALID_SORT_ORDER = 10;

    @Mock
    private LearningAreaRepository repository;

    @Mock
    private TranslationService translationService;

    @InjectMocks
    private LearningAreaService service;

    @Test
    void shouldReturnAllActiveAreas() {
        LearningAreaEntity area = createEntity(VALID_CODE, VALID_NAME);
        given(repository.findAllByIsActiveTrueOrderBySortOrderAscIdAsc())
                .willReturn(List.of(area));
        given(translationService.translate(anyString())).willReturn(VALID_NAME);

        var result = service.getAllActive();

        assertThat(result).hasSize(1);
        assertThat(result.get(0).code()).isEqualTo(VALID_CODE);
        verify(repository).findAllByIsActiveTrueOrderBySortOrderAscIdAsc();
    }

    @Test
    void shouldReturnAreaById() {
        LearningAreaEntity area = createEntity(VALID_CODE, VALID_NAME);
        ReflectionTestUtils.setField(area, "id", EXISTING_ID);
        given(repository.findById(EXISTING_ID)).willReturn(Optional.of(area));
        given(translationService.translate(anyString())).willReturn(VALID_NAME);

        var result = service.getById(EXISTING_ID);

        assertThat(result.id()).isEqualTo(EXISTING_ID);
        assertThat(result.code()).isEqualTo(VALID_CODE);
    }

    @Test
    void shouldThrowNotFoundExceptionWhenAreaNotFound() {
        given(repository.findById(999L)).willReturn(Optional.empty());

        assertThatThrownBy(() -> service.getById(999L))
                .isInstanceOf(NotFoundException.class)
                .hasMessageContaining("Learning area not found");
    }

    @Test
    void shouldCreateLearningArea() {
        given(repository.existsByCode(VALID_CODE)).willReturn(false);
        given(repository.saveAndFlush(any(LearningAreaEntity.class)))
                .willAnswer(invocation -> {
                    LearningAreaEntity entity = invocation.getArgument(0);
                    ReflectionTestUtils.setField(entity, "id", EXISTING_ID);
                    return entity;
                });
        given(translationService.translate(anyString())).willReturn(VALID_NAME);

        LearningAreaCreateRequest request = new LearningAreaCreateRequest(
                VALID_NAME, null, "science", "#4CAF50", VALID_SORT_ORDER, 1L);

        var result = service.create(request);

        assertThat(result.id()).isEqualTo(EXISTING_ID);
        verify(repository).existsByCode(VALID_CODE);
        verify(repository).saveAndFlush(any(LearningAreaEntity.class));
    }

    @Test
    void shouldThrowBusinessExceptionWhenDuplicateCode() {
        given(repository.existsByCode(VALID_CODE)).willReturn(true);

        LearningAreaCreateRequest request = new LearningAreaCreateRequest(
                VALID_NAME, null, null, null, VALID_SORT_ORDER, 1L);

        assertThatThrownBy(() -> service.create(request))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("already exists");

        verify(repository, never()).saveAndFlush(any());
    }

    @Test
    void shouldThrowBusinessExceptionWhenNameIsBlank() {
        LearningAreaCreateRequest request = new LearningAreaCreateRequest(
                "   ", null, null, null, VALID_SORT_ORDER, 1L);

        assertThatThrownBy(() -> service.create(request))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("Name cannot be blank");
    }

    @Test
    void shouldUpdateLearningArea() {
        LearningAreaEntity area = createEntity(VALID_CODE, VALID_NAME);
        ReflectionTestUtils.setField(area, "id", EXISTING_ID);
        given(repository.findById(EXISTING_ID)).willReturn(Optional.of(area));
        given(repository.saveAndFlush(any(LearningAreaEntity.class)))
                .willAnswer(invocation -> invocation.getArgument(0));
        given(translationService.translate(anyString())).willReturn("Updated");

        LearningAreaUpdateRequest request = new LearningAreaUpdateRequest(
                "Updated", null, "science", "#4CAF50", 20, true);

        var result = service.update(EXISTING_ID, request);

        assertThat(result.sortOrder()).isEqualTo(20);
        verify(repository).saveAndFlush(any(LearningAreaEntity.class));
    }

    @Test
    void shouldDeleteLearningArea() {
        service.delete(EXISTING_ID);
        verify(repository).deleteById(EXISTING_ID);
        verify(repository).flush();
    }

    @Test
    void shouldThrowBusinessExceptionWhenDeleteWithReferences() {
        willThrow(DataIntegrityViolationException.class)
                .given(repository).deleteById(EXISTING_ID);

        assertThatThrownBy(() -> service.delete(EXISTING_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("used in subjects");
    }

    @Test
    void shouldNormalizeCodeToLowerCase() {
        given(repository.existsByCode("stem")).willReturn(false);
        given(repository.saveAndFlush(any(LearningAreaEntity.class)))
                .willAnswer(invocation -> {
                    LearningAreaEntity entity = invocation.getArgument(0);
                    ReflectionTestUtils.setField(entity, "id", EXISTING_ID);
                    return entity;
                });
        given(translationService.translate(anyString())).willReturn("STEM");

        LearningAreaCreateRequest request = new LearningAreaCreateRequest(
                "STEM", null, null, null, VALID_SORT_ORDER, 1L);

        var result = service.create(request);
    }

    @Test
    void shouldPartiallyUpdateName() {
        LearningAreaEntity area = createEntity(VALID_CODE, VALID_NAME);
        ReflectionTestUtils.setField(area, "id", EXISTING_ID);
        given(repository.findById(EXISTING_ID)).willReturn(Optional.of(area));
        given(repository.saveAndFlush(any(LearningAreaEntity.class)))
                .willAnswer(invocation -> invocation.getArgument(0));
        given(translationService.translate(anyString())).willReturn("Updated Name");

        PatchLearningAreaRequest request = new PatchLearningAreaRequest(
                "Updated Name", null, null, null, null, null);

        var result = service.partialUpdate(EXISTING_ID, request);

        assertThat(result.name()).isEqualTo("Updated Name");
        verify(repository).saveAndFlush(any(LearningAreaEntity.class));
    }

    @Test
    void shouldPartiallyUpdateDescription() {
        LearningAreaEntity area = createEntity(VALID_CODE, VALID_NAME);
        ReflectionTestUtils.setField(area, "id", EXISTING_ID);
        given(repository.findById(EXISTING_ID)).willReturn(Optional.of(area));
        given(repository.saveAndFlush(any(LearningAreaEntity.class)))
                .willAnswer(invocation -> invocation.getArgument(0));
        given(translationService.translate(anyString())).willReturn(VALID_NAME);

        PatchLearningAreaRequest request = new PatchLearningAreaRequest(
                null, "New description", null, null, null, null);

        var result = service.partialUpdate(EXISTING_ID, request);

        assertThat(result.description()).isEqualTo(VALID_NAME);
        verify(repository).saveAndFlush(any(LearningAreaEntity.class));
    }

    @Test
    void shouldPartiallyUpdateIcon() {
        LearningAreaEntity area = createEntity(VALID_CODE, VALID_NAME);
        ReflectionTestUtils.setField(area, "id", EXISTING_ID);
        given(repository.findById(EXISTING_ID)).willReturn(Optional.of(area));
        given(repository.saveAndFlush(any(LearningAreaEntity.class)))
                .willAnswer(invocation -> invocation.getArgument(0));
        given(translationService.translate(anyString())).willReturn(VALID_NAME);

        PatchLearningAreaRequest request = new PatchLearningAreaRequest(
                null, null, "new-icon", null, null, null);

        var result = service.partialUpdate(EXISTING_ID, request);

        verify(repository).saveAndFlush(any(LearningAreaEntity.class));
    }

    @Test
    void shouldPartiallyUpdateColor() {
        LearningAreaEntity area = createEntity(VALID_CODE, VALID_NAME);
        ReflectionTestUtils.setField(area, "id", EXISTING_ID);
        given(repository.findById(EXISTING_ID)).willReturn(Optional.of(area));
        given(repository.saveAndFlush(any(LearningAreaEntity.class)))
                .willAnswer(invocation -> invocation.getArgument(0));
        given(translationService.translate(anyString())).willReturn(VALID_NAME);

        PatchLearningAreaRequest request = new PatchLearningAreaRequest(
                null, null, null, "#FF0000", null, null);

        var result = service.partialUpdate(EXISTING_ID, request);

        verify(repository).saveAndFlush(any(LearningAreaEntity.class));
    }

    @Test
    void shouldPartiallyUpdateSortOrder() {
        LearningAreaEntity area = createEntity(VALID_CODE, VALID_NAME);
        ReflectionTestUtils.setField(area, "id", EXISTING_ID);
        given(repository.findById(EXISTING_ID)).willReturn(Optional.of(area));
        given(repository.saveAndFlush(any(LearningAreaEntity.class)))
                .willAnswer(invocation -> invocation.getArgument(0));
        given(translationService.translate(anyString())).willReturn(VALID_NAME);

        PatchLearningAreaRequest request = new PatchLearningAreaRequest(
                null, null, null, null, 99, null);

        var result = service.partialUpdate(EXISTING_ID, request);

        assertThat(result.sortOrder()).isEqualTo(99);
        verify(repository).saveAndFlush(any(LearningAreaEntity.class));
    }

    @Test
    void shouldPartiallyUpdateActiveStatus() {
        LearningAreaEntity area = createEntity(VALID_CODE, VALID_NAME);
        ReflectionTestUtils.setField(area, "id", EXISTING_ID);
        given(repository.findById(EXISTING_ID)).willReturn(Optional.of(area));
        given(repository.saveAndFlush(any(LearningAreaEntity.class)))
                .willAnswer(invocation -> invocation.getArgument(0));
        given(translationService.translate(anyString())).willReturn(VALID_NAME);

        PatchLearningAreaRequest request = new PatchLearningAreaRequest(
                null, null, null, null, null, false);

        var result = service.partialUpdate(EXISTING_ID, request);

        assertThat(result.active()).isFalse();
        verify(repository).saveAndFlush(any(LearningAreaEntity.class));
    }

    @Test
    void shouldThrowBusinessExceptionWhenPartialUpdateHasNoChanges() {
        LearningAreaEntity area = createEntity(VALID_CODE, VALID_NAME);
        ReflectionTestUtils.setField(area, "id", EXISTING_ID);
        given(repository.findById(EXISTING_ID)).willReturn(Optional.of(area));

        PatchLearningAreaRequest request = new PatchLearningAreaRequest(
                null, null, null, null, null, null);

        assertThatThrownBy(() -> service.partialUpdate(EXISTING_ID, request))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("No fields to update");
    }

    @Test
    void shouldThrowNotFoundExceptionWhenPartialUpdateForNonExisting() {
        given(repository.findById(999L)).willReturn(Optional.empty());

        PatchLearningAreaRequest request = new PatchLearningAreaRequest(
                "New Name", null, null, null, null, null);

        assertThatThrownBy(() -> service.partialUpdate(999L, request))
                .isInstanceOf(NotFoundException.class)
                .hasMessageContaining("Learning area not found");
    }

    @Test
    void shouldThrowNotFoundExceptionWhenUpdateForNonExisting() {
        given(repository.findById(999L)).willReturn(Optional.empty());

        LearningAreaUpdateRequest request = new LearningAreaUpdateRequest(
                "New Name", null, null, null, 20, true);

        assertThatThrownBy(() -> service.update(999L, request))
                .isInstanceOf(NotFoundException.class)
                .hasMessageContaining("Learning area not found");
    }

    @Test
    void shouldThrowBusinessExceptionWhenUpdateWithDuplicateData() {
        LearningAreaEntity area = createEntity(VALID_CODE, VALID_NAME);
        ReflectionTestUtils.setField(area, "id", EXISTING_ID);
        given(repository.findById(EXISTING_ID)).willReturn(Optional.of(area));
        given(repository.saveAndFlush(any(LearningAreaEntity.class)))
                .willThrow(DataIntegrityViolationException.class);

        LearningAreaUpdateRequest request = new LearningAreaUpdateRequest(
                "New Name", null, null, null, 20, true);

        assertThatThrownBy(() -> service.update(EXISTING_ID, request))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("already exists");
    }

    @Test
    void shouldThrowBusinessExceptionWhenCreateWithDuplicateData() {
        given(repository.existsByCode(VALID_CODE)).willReturn(false);
        given(repository.saveAndFlush(any(LearningAreaEntity.class)))
                .willThrow(DataIntegrityViolationException.class);

        LearningAreaCreateRequest request = new LearningAreaCreateRequest(
                VALID_NAME, null, null, null, VALID_SORT_ORDER, 1L);

        assertThatThrownBy(() -> service.create(request))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("already exists");
    }

    @Test
    void shouldNormalizeName() {
        given(repository.existsByCode(anyString())).willReturn(false);
        given(repository.saveAndFlush(any(LearningAreaEntity.class)))
                .willAnswer(invocation -> {
                    LearningAreaEntity entity = invocation.getArgument(0);
                    ReflectionTestUtils.setField(entity, "id", EXISTING_ID);
                    return entity;
                });
        given(translationService.translate(anyString())).willReturn("STEM");

        LearningAreaCreateRequest request = new LearningAreaCreateRequest(
                "  STEM  ", null, null, null, VALID_SORT_ORDER, 1L);

        var result = service.create(request);

        assertThat(result.name()).isEqualTo("STEM");
    }

    @Test
    void shouldThrowBusinessExceptionWhenNameIsNull() {
        LearningAreaCreateRequest request = new LearningAreaCreateRequest(
                null, null, null, null, VALID_SORT_ORDER, 1L);

        assertThatThrownBy(() -> service.create(request))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("Name cannot be null");
    }

    @Test
    void shouldThrowNotFoundExceptionWhenDeleteNonExisting() {
        willThrow(EmptyResultDataAccessException.class)
                .given(repository).deleteById(999L);

        assertThatThrownBy(() -> service.delete(999L))
                .isInstanceOf(NotFoundException.class)
                .hasMessageContaining("Learning area not found");
    }

    @Test
    void shouldReturnEmptyListWhenNoActiveAreas() {
        given(repository.findAllByIsActiveTrueOrderBySortOrderAscIdAsc())
                .willReturn(List.of());

        var result = service.getAllActive();

        assertThat(result).isEmpty();
        verify(repository).findAllByIsActiveTrueOrderBySortOrderAscIdAsc();
    }

    @Test
    void shouldCreateLearningAreaWithDefaultSortOrder() {
        given(repository.existsByCode(VALID_CODE)).willReturn(false);
        given(repository.saveAndFlush(any(LearningAreaEntity.class)))
                .willAnswer(invocation -> {
                    LearningAreaEntity entity = invocation.getArgument(0);
                    ReflectionTestUtils.setField(entity, "id", EXISTING_ID);
                    return entity;
                });
        given(translationService.translate(anyString())).willReturn(VALID_NAME);

        LearningAreaCreateRequest request = new LearningAreaCreateRequest(
                VALID_NAME, null, null, null, null, 1L);

        var result = service.create(request);

        assertThat(result.id()).isEqualTo(EXISTING_ID);
        verify(repository).saveAndFlush(any(LearningAreaEntity.class));
    }

    private LearningAreaEntity createEntity(String code, String name) {
        EducationSystemEntity system = new EducationSystemEntity("RUSSIA", "Russia", null, 0L);
        return new LearningAreaEntity(
                code, name, "learning.area." + code + ".name",
                null, null, null, VALID_SORT_ORDER, 0L, system);
    }
}
