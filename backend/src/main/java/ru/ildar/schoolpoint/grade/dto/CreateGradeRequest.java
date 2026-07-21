package ru.ildar.schoolpoint.grade.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import ru.ildar.schoolpoint.grade.entity.GradeCategory;
import java.time.LocalDate;

public record CreateGradeRequest(
        @NotNull
        Long courseId,
        
        @NotNull
        Long studentId,
        
        @NotNull
        Long gradeValueId,
        
        LocalDate lessonDate,
        
        GradeCategory category,
        
        String description,
        
        @Size(max = 1000)
        String comment
) {
}
