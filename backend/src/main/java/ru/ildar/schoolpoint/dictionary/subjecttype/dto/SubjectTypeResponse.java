package ru.ildar.schoolpoint.dictionary.subjecttype.dto;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Getter
@NoArgsConstructor
@AllArgsConstructor
public class SubjectTypeResponse {

    private Long id;
    private String code;
    private String name;
    private Integer sortOrder;
    private Boolean isActive;
    private Long version;
}
