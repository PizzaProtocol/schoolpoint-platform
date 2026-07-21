package ru.ildar.schoolpoint.grade.dto;


import ru.ildar.schoolpoint.grade.entity.GradeCategory;
import ru.ildar.schoolpoint.grade.entity.GradeStatus;

import java.time.LocalDate;

public record GradeResponse(
      Long id,
      Long studentId,
      Long courseId,
      Long  createdById,
      Integer value,
      String comment,
      GradeStatus status,
      LocalDate lessonDate,
      String description,
      GradeCategory category
) {
}
