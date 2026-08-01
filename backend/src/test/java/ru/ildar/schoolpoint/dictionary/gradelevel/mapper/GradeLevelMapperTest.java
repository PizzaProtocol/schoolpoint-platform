package ru.ildar.schoolpoint.dictionary.gradelevel.mapper;

import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.dictionary.educationsystem.entity.EducationSystemEntity;
import ru.ildar.schoolpoint.dictionary.gradelevel.dto.GradeLevelEducationSystemRef;
import ru.ildar.schoolpoint.dictionary.gradelevel.dto.GradeLevelResponse;
import ru.ildar.schoolpoint.dictionary.gradelevel.entity.GradeLevelEntity;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class GradeLevelMapperTest {

    private final GradeLevelMapper mapper = new GradeLevelMapperImpl();

    @Test
    void mapsEntityToResponse() {
        EducationSystemEntity es = new EducationSystemEntity("RUSSIA", "Россия", null, 0L);
        GradeLevelEntity entity = new GradeLevelEntity("GRADE_1", "1 класс", "Description", es, 1, 0L);

        GradeLevelResponse response = mapper.toResponse(entity);

        assertThat(response.id()).isEqualTo(entity.getId());
        assertThat(response.code()).isEqualTo("GRADE_1");
        assertThat(response.name()).isEqualTo("1 класс");
        assertThat(response.description()).isEqualTo("Description");
        assertThat(response.sortOrder()).isEqualTo(1);
        assertThat(response.isActive()).isTrue();

        GradeLevelEducationSystemRef eduRef = response.educationSystem();
        assertThat(eduRef).isNotNull();
        assertThat(eduRef.id()).isEqualTo(es.getId());
        assertThat(eduRef.code()).isEqualTo("RUSSIA");
        assertThat(eduRef.name()).isEqualTo("Россия");
    }

    @Test
    void mapsEntityListToResponseList() {
        EducationSystemEntity es = new EducationSystemEntity("RUSSIA", "Россия", null, 0L);
        GradeLevelEntity entity1 = new GradeLevelEntity("GRADE_1", "1 класс", null, es, 1, 0L);
        GradeLevelEntity entity2 = new GradeLevelEntity("GRADE_2", "2 класс", null, es, 2, 0L);

        List<GradeLevelResponse> responses = mapper.toResponseList(List.of(entity1, entity2));

        assertThat(responses).hasSize(2);
        assertThat(responses.get(0).code()).isEqualTo("GRADE_1");
        assertThat(responses.get(1).code()).isEqualTo("GRADE_2");
    }

    @Test
    void mapsActiveStatusCorrectly() {
        EducationSystemEntity es = new EducationSystemEntity("RUSSIA", "Россия", null, 0L);
        GradeLevelEntity inactiveEntity = new GradeLevelEntity("GRADE_1", "1 класс", null, es, 1, 0L);
        inactiveEntity.deactivate(0L);

        GradeLevelResponse response = mapper.toResponse(inactiveEntity);

        assertThat(response.isActive()).isFalse();
    }
}
