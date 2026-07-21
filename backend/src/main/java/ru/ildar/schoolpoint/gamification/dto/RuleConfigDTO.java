package ru.ildar.schoolpoint.gamification.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import ru.ildar.schoolpoint.gamification.rule.RuleType;

import java.util.Map;

public record RuleConfigDTO(
        @JsonProperty("threshold")
        Long threshold,
        
        @JsonProperty("operator")
        String operator,
        
        @JsonProperty("metadata")
        Map<String, Object> metadata
) {
    public RuleConfigDTO {
        if (operator == null || operator.isBlank()) {
            operator = ">=";
        }
    }
    
    public static RuleConfigDTO fromJson(String json) {
        // This will be implemented with ObjectMapper in the service
        throw new UnsupportedOperationException("Use RuleConfigService to parse JSON");
    }
}
