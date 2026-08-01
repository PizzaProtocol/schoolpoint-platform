package ru.ildar.schoolpoint.education.application.dto;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class BulkErrorResponse {

    private String errorCode;
    private String message;
    private Long programId;
    private Long gradeId;
    private Long subjectId;
}
