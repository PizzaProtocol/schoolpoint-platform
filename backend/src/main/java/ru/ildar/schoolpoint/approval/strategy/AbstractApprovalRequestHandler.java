package ru.ildar.schoolpoint.approval.strategy;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import ru.ildar.schoolpoint.approval.dto.CreateApprovalRequest;
import ru.ildar.schoolpoint.approval.entity.ApprovalRequestEntity;
import ru.ildar.schoolpoint.approval.exception.ApprovalExecutionException;

public abstract class AbstractApprovalRequestHandler implements ApprovalRequestHandler {

    protected final ObjectMapper objectMapper;

    protected AbstractApprovalRequestHandler(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    @Override
    public void validatePayload(String payload) {
    }

    protected <T> T readPayload(ApprovalRequestEntity request, Class<T> type) {
        return deserialize(request.getPayload(), type, "request " + request.getId());
    }

    protected <T> T readPayload(CreateApprovalRequest request, Class<T> type) {
        return deserialize(request.getPayload(), type, "create request");
    }

    protected <T> T readPayloadRaw(String payload, Class<T> type, String context) {
        return deserialize(payload, type, context);
    }

    private <T> T deserialize(String payload, Class<T> type, String context) {
        if (payload == null || payload.isBlank()) {
            throw new ApprovalExecutionException("Payload is empty for " + context);
        }
        try {
            return objectMapper.readValue(payload, type);
        } catch (Exception e) {
            throw new ApprovalExecutionException(
                    "Failed to deserialize payload for " + context + ": " + e.getMessage(), e
            );
        }
    }

    protected JsonNode readPayloadAsJson(ApprovalRequestEntity request) {
        String payload = request.getPayload();
        if (payload == null || payload.isBlank()) {
            throw new ApprovalExecutionException("Payload is empty for request " + request.getId());
        }
        try {
            return objectMapper.readTree(payload);
        } catch (Exception e) {
            throw new ApprovalExecutionException(
                    "Failed to parse payload as JSON for request " + request.getId() + ": " + e.getMessage(),
                    e
            );
        }
    }

    protected String writePayload(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (Exception e) {
            throw new ApprovalExecutionException("Failed to serialize payload: " + e.getMessage(), e);
        }
    }
}
