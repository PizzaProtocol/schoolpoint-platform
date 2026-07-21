package ru.ildar.schoolpoint.programs.curriculum.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

public class CurriculumTopicPatchRequest {

    private String name;
    private String code;
    private String description;
    private Integer sortOrder;
    private Long version;

    private boolean nameSet;
    private boolean codeSet;
    private boolean descriptionSet;
    private boolean sortOrderSet;
    private boolean versionSet;

    @JsonProperty
    public void setName(String name) {
        this.name = name;
        this.nameSet = true;
    }

    @JsonProperty
    public void setCode(String code) {
        this.code = code;
        this.codeSet = true;
    }

    @JsonProperty
    public void setDescription(String description) {
        this.description = description;
        this.descriptionSet = true;
    }

    @JsonProperty
    public void setSortOrder(Integer sortOrder) {
        this.sortOrder = sortOrder;
        this.sortOrderSet = true;
    }

    @JsonProperty
    public void setVersion(Long version) {
        this.version = version;
        this.versionSet = true;
    }

    @Size(min = 1, max = 255)
    public String getName() { return name; }

    @Size(max = 50)
    public String getCode() { return code; }

    public String getDescription() { return description; }

    @PositiveOrZero
    public Integer getSortOrder() { return sortOrder; }

    @PositiveOrZero
    public Long getVersion() { return version; }

    public boolean isNameSet() { return nameSet; }
    public boolean isCodeSet() { return codeSet; }
    public boolean isDescriptionSet() { return descriptionSet; }
    public boolean isSortOrderSet() { return sortOrderSet; }
    public boolean isVersionSet() { return versionSet; }
}
