package ru.ildar.schoolpoint.education.domain.model.pdf;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

@DisplayName("IntegerListConverter — comma-separated List<Integer> ↔ TEXT column")
class IntegerListConverterTest {

    private final IntegerListConverter converter = new IntegerListConverter();

    @Test
    @DisplayName("convertToDatabaseColumn: null → null")
    void nullToDb() {
        assertThat(converter.convertToDatabaseColumn(null)).isNull();
    }

    @Test
    @DisplayName("convertToDatabaseColumn: empty list → null")
    void emptyToDb() {
        assertThat(converter.convertToDatabaseColumn(List.of())).isNull();
    }

    @Test
    @DisplayName("convertToDatabaseColumn: [0, 2, 3] → \"0,2,3\"")
    void listToDb() {
        assertThat(converter.convertToDatabaseColumn(List.of(0, 2, 3))).isEqualTo("0,2,3");
    }

    @Test
    @DisplayName("convertToEntityAttribute: null → null")
    void nullToEntity() {
        assertThat(converter.convertToEntityAttribute(null)).isNull();
    }

    @Test
    @DisplayName("convertToEntityAttribute: blank → null")
    void blankToEntity() {
        assertThat(converter.convertToEntityAttribute("  ")).isNull();
    }

    @Test
    @DisplayName("convertToEntityAttribute: \"0,2,3\" → [0, 2, 3]")
    void dbToEntity() {
        assertThat(converter.convertToEntityAttribute("0,2,3")).containsExactly(0, 2, 3);
    }

    @Test
    @DisplayName("round-trip: list → db → list")
    void roundTrip() {
        List<Integer> original = List.of(0, 1, 3, 4);
        String db = converter.convertToDatabaseColumn(original);
        List<Integer> restored = converter.convertToEntityAttribute(db);
        assertThat(restored).containsExactly(0, 1, 3, 4);
    }
}
