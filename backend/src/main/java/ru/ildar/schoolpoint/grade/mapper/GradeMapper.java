package ru.ildar.schoolpoint.grade.mapper;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.grade.dto.GradeResponse;
import ru.ildar.schoolpoint.grade.entity.GradeEntity;

public class GradeMapper {
   public GradeResponse toResponse(GradeEntity entity) {
       return new GradeResponse(
               entity.getId(),
               entity.getStudent() != null ? entity.getStudent().getId() : null,
               entity.getCourse() != null ? entity.getCourse().getId() : null,
               entity.getCreatedBy() != null ? entity.getCreatedBy().getId() : null,
               entity.getGradeValue() != null ? entity.getGradeValue().getGradeValue() : null,
               entity.getComment(),
               entity.getStatus(),
               entity.getLessonDate(),
               entity.getDescription(),
               entity.getCategory()
       );
   }
}
