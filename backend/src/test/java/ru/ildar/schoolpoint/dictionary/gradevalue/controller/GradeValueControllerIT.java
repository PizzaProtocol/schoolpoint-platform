package ru.ildar.schoolpoint.dictionary.gradevalue.controller;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.dictionary.gradescale.entity.GradeScaleEntity;
import ru.ildar.schoolpoint.dictionary.gradescale.repository.GradeScaleRepository;
import ru.ildar.schoolpoint.dictionary.gradevalue.dto.CreateGradeValueRequest;
import ru.ildar.schoolpoint.dictionary.gradevalue.entity.GradeValueEntity;
import ru.ildar.schoolpoint.dictionary.gradevalue.repository.GradeValueRepository;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Integration tests for GradeValueController.
 * Tests the full HTTP contract including database interactions.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class GradeValueControllerIT {

    @Autowired
    private MockMvc mockMvc;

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
    void shouldCreateGradeValueAndPersistToDatabase() throws Exception {
        // Arrange
        GradeScaleEntity scale = createAndSaveScale("TEST", 1, 5);
        CreateGradeValueRequest request = new CreateGradeValueRequest(5, "Excellent", "EX", 1, true);

        // Act
        mockMvc.perform(post("/api/v1/grade-values/scales/{scaleId}", scale.getId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"value\":5,\"label\":\"Excellent\",\"shortLabel\":\"EX\",\"sortOrder\":1,\"active\":true}"))
                .andExpect(status().isCreated())
                .andExpect(content().contentType(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.id").exists())
                .andExpect(jsonPath("$.value").value(5))
                .andExpect(jsonPath("$.label").value("Excellent"))
                .andExpect(jsonPath("$.shortLabel").value("EX"))
                .andExpect(jsonPath("$.sortOrder").value(1))
                .andExpect(jsonPath("$.active").value(true))
                .andExpect(jsonPath("$.scaleId").value(scale.getId().intValue()));

        // Assert - verify persistence
        List<GradeValueEntity> values = gradeValueRepository.findByScaleIdOrderBySortOrderAsc(scale.getId());
        assertThat(values).hasSize(1);
        assertThat(values.get(0).getGradeValue()).isEqualTo(5);
        assertThat(values.get(0).getLabel()).isEqualTo("Excellent");
    }

    @Test
    void shouldReturnConflictWhenDuplicateValueInSameScale() throws Exception {
        // Arrange
        GradeScaleEntity scale = createAndSaveScale("TEST", 1, 5);
        gradeValueRepository.save(createGradeValue(scale, 5, "Excellent", 1));

        // Act & Assert
        mockMvc.perform(post("/api/v1/grade-values/scales/{scaleId}", scale.getId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"value\":5,\"label\":\"Good\",\"shortLabel\":\"GO\",\"sortOrder\":2,\"active\":true}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("DUPLICATE_ERROR"));

        // Verify only one record exists
        List<GradeValueEntity> values = gradeValueRepository.findByScaleIdOrderBySortOrderAsc(scale.getId());
        assertThat(values).hasSize(1);
    }

    @Test
    void shouldReturnConflictWhenDuplicateLabelInSameScaleCaseInsensitive() throws Exception {
        // Arrange
        GradeScaleEntity scale = createAndSaveScale("TEST", 1, 5);
        gradeValueRepository.save(createGradeValue(scale, 5, "Excellent", 1));

        // Act & Assert
        mockMvc.perform(post("/api/v1/grade-values/scales/{scaleId}", scale.getId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"value\":4,\"label\":\"excellent\",\"shortLabel\":\"EX2\",\"sortOrder\":2,\"active\":true}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("DUPLICATE_ERROR"));

        // Verify only one record exists
        List<GradeValueEntity> values = gradeValueRepository.findByScaleIdOrderBySortOrderAsc(scale.getId());
        assertThat(values).hasSize(1);
    }

    @Test
    void shouldAllowSameLabelInDifferentScales() throws Exception {
        // Arrange
        GradeScaleEntity scale1 = createAndSaveScale("SCALE_A", 1, 5);
        GradeScaleEntity scale2 = createAndSaveScale("SCALE_B", 1, 10);

        // Act
        mockMvc.perform(post("/api/v1/grade-values/scales/{scaleId}", scale1.getId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"value\":5,\"label\":\"Excellent\",\"shortLabel\":\"EX\",\"sortOrder\":1,\"active\":true}"))
                .andExpect(status().isCreated());

        mockMvc.perform(post("/api/v1/grade-values/scales/{scaleId}", scale2.getId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"value\":10,\"label\":\"Excellent\",\"shortLabel\":\"EX\",\"sortOrder\":1,\"active\":true}"))
                .andExpect(status().isCreated());

        // Assert
        assertThat(gradeValueRepository.findByScaleIdOrderBySortOrderAsc(scale1.getId())).hasSize(1);
        assertThat(gradeValueRepository.findByScaleIdOrderBySortOrderAsc(scale2.getId())).hasSize(1);
    }

    @Test
    void shouldCreateGradeValueWhenValueEqualsMinimum() throws Exception {
        // Arrange
        GradeScaleEntity scale = createAndSaveScale("TEST", 1, 5);

        // Act
        mockMvc.perform(post("/api/v1/grade-values/scales/{scaleId}", scale.getId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"value\":1,\"label\":\"Minimum\",\"shortLabel\":\"MIN\",\"sortOrder\":1,\"active\":true}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.value").value(1));
    }

    @Test
    void shouldCreateGradeValueWhenValueEqualsMaximum() throws Exception {
        // Arrange
        GradeScaleEntity scale = createAndSaveScale("TEST", 1, 5);

        // Act
        mockMvc.perform(post("/api/v1/grade-values/scales/{scaleId}", scale.getId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"value\":5,\"label\":\"Maximum\",\"shortLabel\":\"MAX\",\"sortOrder\":1,\"active\":true}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.value").value(5));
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