package ru.ildar.schoolpoint.dictionary.subject.dto;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class SubjectResponse {

    private Long id;
    private String name;
    private Long subjectTypeId;
    private String subjectTypeName;
    private Long learningAreaId;
    private String learningAreaName;
    private Integer sortOrder;
    private Boolean isActive;
    private Long version;
}
