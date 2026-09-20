package ru.ildar.schoolpoint.education.domain.model.pdf;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

import java.util.ArrayList;
import java.util.List;

/**
 * JPA converter for {@code List<Integer>} stored as comma-separated values in a TEXT column.
 * Example: {@code [0, 2, 3]} is stored as {@code "0,2,3"}.
 * {@code null} DB value maps to {@code null} list.
 */
@Converter
public class IntegerListConverter implements AttributeConverter<List<Integer>, String> {

    @Override
    public String convertToDatabaseColumn(List<Integer> attribute) {
        if (attribute == null || attribute.isEmpty()) {
            return null;
        }
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < attribute.size(); i++) {
            if (i > 0) sb.append(',');
            sb.append(attribute.get(i));
        }
        return sb.toString();
    }

    @Override
    public List<Integer> convertToEntityAttribute(String dbData) {
        if (dbData == null || dbData.isBlank()) {
            return null;
        }
        String[] parts = dbData.split(",");
        List<Integer> result = new ArrayList<>(parts.length);
        for (String part : parts) {
            result.add(Integer.parseInt(part.trim()));
        }
        return result;
    }
}
