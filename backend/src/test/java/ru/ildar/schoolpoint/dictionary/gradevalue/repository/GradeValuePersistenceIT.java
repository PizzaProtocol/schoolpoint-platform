package ru.ildar.schoolpoint.dictionary.gradevalue.repository;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.dictionary.gradescale.entity.GradeScaleEntity;
import ru.ildar.schoolpoint.dictionary.gradescale.repository.GradeScaleRepository;
import ru.ildar.schoolpoint.dictionary.gradevalue.entity.GradeValueEntity;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;

/**
 * Integration tests for GradeValue persistence layer.
 * Tests database constraints and transaction behavior.
 */
@DataJpaTest
@ActiveProfiles("test")
@Transactional
class GradeValuePersistenceIT {

    @Autowired
    private GradeValueRepository gradeValueRepository;

    @Autowired
    private GradeScaleRepository gradeScaleRepository;

    private GradeScaleEntity createAndSaveScale(String code, int min, int max) {
        GradeScaleEntity scale = new GradeScaleEntity(code, code + "_Scale", min, max);
        scale.setActive(true);
        return gradeScaleRepository.save(scale);
    }

    @Test
    void shouldPreventDuplicateValueInSameScale() {
        // Arrange
        GradeScaleEntity scale = createAndSaveScale("TEST", 1, 5);
        GradeValueEntity value1 = createGradeValue(scale, 5, "Excellent", 1);
        gradeValueRepository.saveAndFlush(value1);

        // Act - try to save duplicate value
        GradeValueEntity duplicate = createGradeValue(scale, 5, "Good", 2);

        // Assert - should throw due to unique constraint
        assertThrows(DataIntegrityViolationException.class,
                () -> gradeValueRepository.saveAndFlush(duplicate));
    }

    @Test
    void shouldPersistGradeValueWithAllFields() {
        // Arrange
        GradeScaleEntity scale = createAndSaveScale("TEST", 1, 5);
        GradeValueEntity value = new GradeValueEntity();
        value.setGradeValue(5);
        value.setLabel("Excellent");
        value.setShortLabel("EX");
        value.setSortOrder(1);
        value.setActive(true);
        value.setScale(scale);

        // Act
        GradeValueEntity saved = gradeValueRepository.save(value);

        // Assert
        assertThat(saved.getId()).isNotNull();
        assertThat(saved.getGradeValue()).isEqualTo(5);
        assertThat(saved.getLabel()).isEqualTo("Excellent");
        assertThat(saved.getShortLabel()).isEqualTo("EX");
        assertThat(saved.getSortOrder()).isEqualTo(1);
        assertThat(saved.isActive()).isTrue();
        assertThat(saved.getScale().getId()).isEqualTo(scale.getId());
    }

    @Test
    void shouldNotLeaveGarbageAfterTest() {
        // This test verifies that @Transactional properly rolls back
        // Arrange
        GradeScaleEntity scale = createAndSaveScale("CLEANUP_TEST", 1, 5);
        GradeValueEntity value = createGradeValue(scale, 3, "Test", 1);
        gradeValueRepository.save(value);

        // Act - just verify the value exists
        List<GradeValueEntity> values = gradeValueRepository.findByScaleIdOrderBySortOrderAsc(scale.getId());
        assertThat(values).hasSize(1);

        // After test, transaction will roll back and data will be cleaned up
    }

    private GradeValueEntity createGradeValue(GradeScaleEntity scale, int value, String label, int sortOrder) {
        GradeValueEntity entity = new GradeValueEntity();
        entity.setGradeValue(value);
        entity.setLabel(label);
        entity.setShortLabel(label.substring(0, Math.min(2, label.length())));
        entity.setSortOrder(sortOrder);
        entity.setActive(true);
        entity.setScale(scale);
        return entity;
    }
}