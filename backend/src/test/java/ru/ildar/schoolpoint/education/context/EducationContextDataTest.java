package ru.ildar.schoolpoint.education.context;

import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.common.entity.ContentBaseEntity;
import ru.ildar.schoolpoint.dictionary.educationsystem.entity.EducationSystemEntity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class EducationContextDataTest {

    @Test
    void shouldCreateWhenAllFieldsPresent() {
        var data = new EducationContextData(1L, "RUSSIA", "Russia");
        assertThat(data.id()).isEqualTo(1L);
        assertThat(data.code()).isEqualTo("RUSSIA");
        assertThat(data.name()).isEqualTo("Russia");
    }

    @Test
    void shouldRejectNullId() {
        assertThatThrownBy(() -> new EducationContextData(null, "RUSSIA", "Russia"))
            .isInstanceOf(NullPointerException.class);
    }

    @Test
    void shouldRejectNullCode() {
        assertThatThrownBy(() -> new EducationContextData(1L, null, "Russia"))
            .isInstanceOf(NullPointerException.class);
    }

    @Test
    void shouldRejectNullName() {
        assertThatThrownBy(() -> new EducationContextData(1L, "RUSSIA", null))
            .isInstanceOf(NullPointerException.class);
    }

    @Test
    void shouldSupportEquality() {
        var a = new EducationContextData(1L, "RUSSIA", "Russia");
        var b = new EducationContextData(1L, "RUSSIA", "Russia");
        assertThat(a).isEqualTo(b);
        assertThat(a.hashCode()).isEqualTo(b.hashCode());
    }

    @Test
    void shouldCreateFromEntity() {
        var entity = new EducationSystemEntity("RUSSIA", "Russia", null, 0L);
        setEntityId(entity, 1L);

        var data = EducationContextData.from(entity);

        assertThat(data.id()).isEqualTo(1L);
        assertThat(data.code()).isEqualTo("RUSSIA");
        assertThat(data.name()).isEqualTo("Russia");
    }

    @Test
    void shouldRejectNullEntity() {
        assertThatThrownBy(() -> EducationContextData.from(null))
            .isInstanceOf(NullPointerException.class);
    }

    private static void setEntityId(EducationSystemEntity entity, Long id) {
        try {
            var field = ContentBaseEntity.class.getDeclaredField("id");
            field.setAccessible(true);
            field.set(entity, id);
        } catch (Exception e) {
            throw new RuntimeException(e);
        }
    }
}
