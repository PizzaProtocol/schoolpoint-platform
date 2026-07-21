package ru.ildar.schoolpoint.dictionary.gradevalue.repository;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.test.context.ActiveProfiles;
import ru.ildar.schoolpoint.dictionary.gradescale.entity.GradeScaleEntity;
import ru.ildar.schoolpoint.dictionary.gradescale.repository.GradeScaleRepository;
import ru.ildar.schoolpoint.dictionary.gradevalue.entity.GradeValueEntity;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;

@DataJpaTest
@ActiveProfiles("test")
class GradeValueRepositoryTest {

    @Autowired
    private GradeValueRepository gradeValueRepository;

    @Autowired
    private GradeScaleRepository gradeScaleRepository;

    private GradeScaleEntity createAndSaveScale(String code, int min, int max) {
        GradeScaleEntity scale = new GradeScaleEntity(code, code + "_Scale", min, max);
        scale.setActive(true);
        return gradeScaleRepository.save(scale);
    }

    private GradeValueEntity createAndSaveGradeValue(GradeScaleEntity scale, int value, String label) {
        GradeValueEntity entity = new GradeValueEntity();
        entity.setGradeValue(value);
        entity.setLabel(label);
        entity.setShortLabel(label.length() >= 2 ? label.substring(0, 2) : label);
        entity.setSortOrder(value);
        entity.setActive(true);
        entity.setScale(scale);
        return gradeValueRepository.save(entity);
    }

    @Test
    void shouldFindByScaleIdOrderBySortOrderAsc() {
        // Arrange
        GradeScaleEntity scale = createAndSaveScale("TEST", 1, 5);
        createAndSaveGradeValue(scale, 3, "Good");
        createAndSaveGradeValue(scale, 1, "Excellent");
        createAndSaveGradeValue(scale, 2, "Average");

        // Act
        List<GradeValueEntity> result = gradeValueRepository.findByScaleIdOrderBySortOrderAsc(scale.getId());

        // Assert
        assertThat(result).hasSize(3);
        assertThat(result.get(0).getGradeValue()).isEqualTo(1);
        assertThat(result.get(1).getGradeValue()).isEqualTo(2);
        assertThat(result.get(2).getGradeValue()).isEqualTo(3);
    }

    @Test
    void shouldReturnEmptyListWhenNoGradeValuesForScale() {
        // Arrange
        GradeScaleEntity scale = createAndSaveScale("EMPTY", 1, 5);

        // Act
        List<GradeValueEntity> result = gradeValueRepository.findByScaleIdOrderBySortOrderAsc(scale.getId());

        // Assert
        assertThat(result).isEmpty();
    }

    @Test
    void shouldCheckExistsByGradeValueAndScaleId() {
        // Arrange
        GradeScaleEntity scale = createAndSaveScale("TEST", 1, 5);
        createAndSaveGradeValue(scale, 5, "Excellent");

        // Act
        boolean exists = gradeValueRepository.existsByGradeValueAndScaleId(5, scale.getId());
        boolean notExists = gradeValueRepository.existsByGradeValueAndScaleId(99, scale.getId());

        // Assert
        assertThat(exists).isTrue();
        assertThat(notExists).isFalse();
    }

    @Test
    void shouldCheckExistsByScaleIdAndLabelIgnoreCase() {
        // Arrange
        GradeScaleEntity scale = createAndSaveScale("TEST", 1, 5);
        createAndSaveGradeValue(scale, 5, "Excellent");

        // Act
        boolean exists = gradeValueRepository.existsByScaleIdAndLabelIgnoreCase(scale.getId(), "excellent");
        boolean notExists = gradeValueRepository.existsByScaleIdAndLabelIgnoreCase(scale.getId(), "unknown");

        // Assert
        assertThat(exists).isTrue();
        assertThat(notExists).isFalse();
    }

    @Test
    void shouldFindAllByOrderBySortOrderAsc() {
        // Arrange
        GradeScaleEntity scale1 = createAndSaveScale("SCALE_A", 1, 5);
        GradeScaleEntity scale2 = createAndSaveScale("SCALE_B", 1, 5);

        createAndSaveGradeValue(scale1, 5, "Excellent");
        createAndSaveGradeValue(scale2, 1, "Good");
        createAndSaveGradeValue(scale1, 3, "Average");

        // Act
        List<GradeValueEntity> result = gradeValueRepository.findAllByOrderBySortOrderAsc();

        // Assert
        assertThat(result).hasSize(3);
        assertThat(result.get(0).getSortOrder()).isEqualTo(1);
        assertThat(result.get(1).getSortOrder()).isEqualTo(3);
        assertThat(result.get(2).getSortOrder()).isEqualTo(5);
    }

    // === Repository Isolation Tests ===

    @Test
    void shouldAllowSameLabelInDifferentScales() {
        // Arrange
        GradeScaleEntity scale1 = createAndSaveScale("SCALE_A", 1, 5);
        GradeScaleEntity scale2 = createAndSaveScale("SCALE_B", 1, 10);

        // Act
        GradeValueEntity value1 = createAndSaveGradeValue(scale1, 5, "Excellent");
        GradeValueEntity value2 = createAndSaveGradeValue(scale2, 10, "Excellent");

        // Assert
        assertThat(value1.getId()).isNotNull();
        assertThat(value2.getId()).isNotNull();
        assertThat(value1.getLabel()).isEqualTo(value2.getLabel());
    }

    @Test
    void shouldAllowSameValueInDifferentScales() {
        // Arrange
        GradeScaleEntity scale1 = createAndSaveScale("SCALE_A", 1, 5);
        GradeScaleEntity scale2 = createAndSaveScale("SCALE_B", 1, 10);

        // Act
        GradeValueEntity value1 = createAndSaveGradeValue(scale1, 5, "Good");
        GradeValueEntity value2 = createAndSaveGradeValue(scale2, 5, "Excellent");

        // Assert
        assertThat(value1.getId()).isNotNull();
        assertThat(value2.getId()).isNotNull();
        assertThat(value1.getGradeValue()).isEqualTo(value2.getGradeValue());
    }

    @Test
    void shouldAllowSameLabelInDifferentScalesCaseInsensitive() {
        // Arrange
        GradeScaleEntity scale1 = createAndSaveScale("SCALE_A", 1, 5);
        GradeScaleEntity scale2 = createAndSaveScale("SCALE_B", 1, 10);

        // Act
        GradeValueEntity value1 = createAndSaveGradeValue(scale1, 5, "Excellent");
        GradeValueEntity value2 = createAndSaveGradeValue(scale2, 10, "excellent");

        // Assert
        assertThat(value1.getId()).isNotNull();
        assertThat(value2.getId()).isNotNull();
    }

    @Test
    void shouldPreventDuplicateValueInSameScale() {
        // Arrange
        GradeScaleEntity scale = createAndSaveScale("TEST", 1, 5);
        createAndSaveGradeValue(scale, 5, "Excellent");

        // Act - try to create another value with same grade value
        GradeValueEntity duplicate = new GradeValueEntity();
        duplicate.setGradeValue(5);
        duplicate.setLabel("Good");
        duplicate.setShortLabel("GO");
        duplicate.setSortOrder(2);
        duplicate.setActive(true);
        duplicate.setScale(scale);

        // Assert - should throw due to unique constraint
        assertThrows(DataIntegrityViolationException.class,
                () -> gradeValueRepository.saveAndFlush(duplicate));
    }
}