package ru.ildar.schoolpoint.dictionary.gradevalue.service;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.DuplicateException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.dictionary.gradescale.entity.GradeScaleEntity;
import ru.ildar.schoolpoint.dictionary.gradescale.entity.GradeScaleTestFactory;
import ru.ildar.schoolpoint.dictionary.gradescale.repository.GradeScaleRepository;
import ru.ildar.schoolpoint.dictionary.gradevalue.dto.CreateGradeValueRequest;
import ru.ildar.schoolpoint.dictionary.gradevalue.dto.GradeValueResponse;
import ru.ildar.schoolpoint.dictionary.gradevalue.entity.GradeValueEntity;
import ru.ildar.schoolpoint.dictionary.gradevalue.repository.GradeValueRepository;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class GradeValueServiceTest {

    @Mock
    private GradeValueRepository gradeValueRepository;

    @Mock
    private GradeScaleRepository gradeScaleRepository;

    @InjectMocks
    private GradeValueService gradeValueService;

    @Test
    void shouldCreateGradeValueWhenValidRequest() {
        // Arrange
        GradeScaleEntity scale = GradeScaleTestFactory.createActiveScale(1L, 1, 5);
        when(gradeScaleRepository.findById(1L)).thenReturn(Optional.of(scale));
        when(gradeValueRepository.existsByGradeValueAndScaleId(any(), any())).thenReturn(false);
        when(gradeValueRepository.existsByScaleIdAndLabelIgnoreCase(any(), any())).thenReturn(false);

        GradeValueEntity savedEntity = new GradeValueEntity();
        savedEntity.setId(1L);
        savedEntity.setGradeValue(5);
        savedEntity.setLabel("Excellent");
        savedEntity.setShortLabel("EX");
        savedEntity.setSortOrder(1);
        savedEntity.setActive(true);
        savedEntity.setScale(scale);

        when(gradeValueRepository.save(any())).thenReturn(savedEntity);

        CreateGradeValueRequest request = new CreateGradeValueRequest(5, "Excellent", "EX", 1, true);

        // Act
        GradeValueResponse response = gradeValueService.create(1L, request);

        // Assert
        assertThat(response).isNotNull();
        assertThat(response.value()).isEqualTo(5);
        assertThat(response.label()).isEqualTo("Excellent");
        assertThat(response.shortLabel()).isEqualTo("EX");
        assertThat(response.sortOrder()).isEqualTo(1);
        assertThat(response.active()).isTrue();
        assertThat(response.scaleId()).isEqualTo(1L);
    }

    @Test
    void shouldThrowNotFoundExceptionWhenScaleDoesNotExist() {
        // Arrange
        when(gradeScaleRepository.findById(999L)).thenReturn(Optional.empty());
        CreateGradeValueRequest request = new CreateGradeValueRequest(5, "Excellent", "EX", 1, true);

        // Act & Assert
        assertThatThrownBy(() -> gradeValueService.create(999L, request))
                .isInstanceOf(NotFoundException.class)
                .hasMessageContaining("Grade scale not found");

        verify(gradeValueRepository, never()).save(any());
    }

    @Test
    void shouldThrowBusinessExceptionWhenValueIsBelowScaleRange() {
        // Arrange
        GradeScaleEntity scale = GradeScaleTestFactory.createActiveScale(1L, 1, 5);
        when(gradeScaleRepository.findById(1L)).thenReturn(Optional.of(scale));
        CreateGradeValueRequest request = new CreateGradeValueRequest(0, "Excellent", "EX", 1, true);

        // Act & Assert
        assertThatThrownBy(() -> gradeValueService.create(1L, request))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("Value must be between 1 and 5");
    }

    @Test
    void shouldThrowBusinessExceptionWhenValueIsAboveScaleRange() {
        // Arrange
        GradeScaleEntity scale = GradeScaleTestFactory.createActiveScale(1L, 1, 5);
        when(gradeScaleRepository.findById(1L)).thenReturn(Optional.of(scale));
        CreateGradeValueRequest request = new CreateGradeValueRequest(10, "Excellent", "EX", 1, true);

        // Act & Assert
        assertThatThrownBy(() -> gradeValueService.create(1L, request))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("Value must be between 1 and 5");
    }

    @Test
    void shouldThrowDuplicateExceptionWhenValueAlreadyExists() {
        // Arrange
        GradeScaleEntity scale = GradeScaleTestFactory.createActiveScale(1L, 1, 5);
        when(gradeScaleRepository.findById(1L)).thenReturn(Optional.of(scale));
        when(gradeValueRepository.existsByGradeValueAndScaleId(5, 1L)).thenReturn(true);
        CreateGradeValueRequest request = new CreateGradeValueRequest(5, "Excellent", "EX", 1, true);

        // Act & Assert
        assertThatThrownBy(() -> gradeValueService.create(1L, request))
                .isInstanceOf(DuplicateException.class)
                .hasMessageContaining("Grade value with the same value or label already exists");
    }

    @Test
    void shouldThrowDuplicateExceptionWhenLabelAlreadyExistsCaseInsensitive() {
        // Arrange
        GradeScaleEntity scale = GradeScaleTestFactory.createActiveScale(1L, 1, 5);
        when(gradeScaleRepository.findById(1L)).thenReturn(Optional.of(scale));
        when(gradeValueRepository.existsByGradeValueAndScaleId(5, 1L)).thenReturn(false);
        when(gradeValueRepository.existsByScaleIdAndLabelIgnoreCase(1L, "excellent")).thenReturn(true);
        CreateGradeValueRequest request = new CreateGradeValueRequest(5, "excellent", "EX", 1, true);

        // Act & Assert
        assertThatThrownBy(() -> gradeValueService.create(1L, request))
                .isInstanceOf(DuplicateException.class)
                .hasMessageContaining("Grade value with the same value or label already exists");
    }

    @Test
    void shouldThrowBusinessExceptionWhenScaleIsInactive() {
        // Arrange
        GradeScaleEntity scale = GradeScaleTestFactory.createInactiveScale(1L, 1, 5);
        when(gradeScaleRepository.findById(1L)).thenReturn(Optional.of(scale));
        CreateGradeValueRequest request = new CreateGradeValueRequest(5, "Excellent", "EX", 1, true);

        // Act & Assert
        assertThatThrownBy(() -> gradeValueService.create(1L, request))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("scale is inactive");
    }

    @Test
    void shouldCreateGradeValueWhenValueEqualsMinimum() {
        // Arrange
        GradeScaleEntity scale = GradeScaleTestFactory.createActiveScale(1L, 1, 5);
        when(gradeScaleRepository.findById(1L)).thenReturn(Optional.of(scale));
        when(gradeValueRepository.existsByGradeValueAndScaleId(any(), any())).thenReturn(false);
        when(gradeValueRepository.existsByScaleIdAndLabelIgnoreCase(any(), any())).thenReturn(false);

        GradeValueEntity savedEntity = new GradeValueEntity();
        savedEntity.setId(1L);
        savedEntity.setGradeValue(1);
        savedEntity.setLabel("Minimum");
        savedEntity.setShortLabel("MIN");
        savedEntity.setSortOrder(1);
        savedEntity.setActive(true);
        savedEntity.setScale(scale);

        when(gradeValueRepository.save(any())).thenReturn(savedEntity);

        CreateGradeValueRequest request = new CreateGradeValueRequest(1, "Minimum", "MIN", 1, true);

        // Act
        GradeValueResponse response = gradeValueService.create(1L, request);

        // Assert
        assertThat(response.value()).isEqualTo(1);
    }

    @Test
    void shouldCreateGradeValueWhenValueEqualsMaximum() {
        // Arrange
        GradeScaleEntity scale = GradeScaleTestFactory.createActiveScale(1L, 1, 5);
        when(gradeScaleRepository.findById(1L)).thenReturn(Optional.of(scale));
        when(gradeValueRepository.existsByGradeValueAndScaleId(any(), any())).thenReturn(false);
        when(gradeValueRepository.existsByScaleIdAndLabelIgnoreCase(any(), any())).thenReturn(false);

        GradeValueEntity savedEntity = new GradeValueEntity();
        savedEntity.setId(1L);
        savedEntity.setGradeValue(5);
        savedEntity.setLabel("Maximum");
        savedEntity.setShortLabel("MAX");
        savedEntity.setSortOrder(1);
        savedEntity.setActive(true);
        savedEntity.setScale(scale);

        when(gradeValueRepository.save(any())).thenReturn(savedEntity);

        CreateGradeValueRequest request = new CreateGradeValueRequest(5, "Maximum", "MAX", 1, true);

        // Act
        GradeValueResponse response = gradeValueService.create(1L, request);

        // Assert
        assertThat(response.value()).isEqualTo(5);
    }
}