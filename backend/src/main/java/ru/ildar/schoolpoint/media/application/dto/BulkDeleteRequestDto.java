package ru.ildar.schoolpoint.media.application.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import java.util.List;

public class BulkDeleteRequestDto {

    @NotEmpty(message = "Ids must not be empty")
    private List<@NotNull(message = "Id must not be null") Long> ids;

    @NotBlank(message = "Reason is required")
    private String reason;
    private String details;

    public List<Long> getIds() { return ids; }
    public void setIds(List<Long> ids) { this.ids = ids; }
    public String getReason() { return reason; }
    public void setReason(String reason) { this.reason = reason; }
    public String getDetails() { return details; }
    public void setDetails(String details) { this.details = details; }
}
