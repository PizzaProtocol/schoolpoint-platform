package ru.ildar.schoolpoint.education.application.dto;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.util.List;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class GradeSubjectBulkResponse {

    private int totalProcessed;
    private int created;
    private int skipped;
    private int failed;
    private List<BulkErrorResponse> errors;
}
